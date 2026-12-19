package main

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"log"
	"net/http"
	"os"
	"os/signal"
	"strconv"
	"strings"
	"syscall"
	"time"
)

// agentVersion can be overridden at build time via:
// -ldflags="-X main.agentVersion=abc1234"
var agentVersion = "dev"

func writeJSON(w http.ResponseWriter, status int, payload any) {
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	w.Header().Set("Cache-Control", "no-store")
	w.Header().Set("X-Content-Type-Options", "nosniff")
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(payload)
}

func writeJSONError(w http.ResponseWriter, status int, message string) {
	writeJSON(w, status, map[string]string{"error": message})
}

func buildMux(collector *metricsCollector, roots []string) http.Handler {
	mux := http.NewServeMux()

	mux.HandleFunc("GET /metrics", func(w http.ResponseWriter, r *http.Request) {
		snap := collector.collect(r.Context())
		writeJSON(w, http.StatusOK, snap)
	})

	mux.HandleFunc("GET /users", func(w http.ResponseWriter, r *http.Request) {
		writeJSON(w, http.StatusOK, readUsers(r.Context()))
	})

	mux.HandleFunc("GET /services", func(w http.ResponseWriter, r *http.Request) {
		writeJSON(w, http.StatusOK, readServices(r.Context()))
	})

	mux.HandleFunc("GET /cron", func(w http.ResponseWriter, r *http.Request) {
		writeJSON(w, http.StatusOK, readCron(r.Context()))
	})

	mux.HandleFunc("GET /network", func(w http.ResponseWriter, r *http.Request) {
		writeJSON(w, http.StatusOK, readNetworkInfo(r.Context()))
	})

	mux.HandleFunc("GET /logs", func(w http.ResponseWriter, r *http.Request) {
		unit := r.URL.Query().Get("unit")
		lines, _ := strconv.Atoi(r.URL.Query().Get("lines"))
		writeJSON(w, http.StatusOK, readLogs(r.Context(), unit, lines))
	})

	mux.HandleFunc("GET /fs/list", func(w http.ResponseWriter, r *http.Request) {
		listing, err := listDirectory(r.URL.Query().Get("path"), roots)
		if err != nil {
			handleFSError(w, err)
			return
		}
		writeJSON(w, http.StatusOK, listing)
	})

	mux.HandleFunc("GET /fs/read", func(w http.ResponseWriter, r *http.Request) {
		preview, err := readFilePreview(r.URL.Query().Get("path"), roots)
		if err != nil {
			handleFSError(w, err)
			return
		}
		writeJSON(w, http.StatusOK, preview)
	})

	mux.HandleFunc("GET /fs/download", func(w http.ResponseWriter, r *http.Request) {
		f, info, name, err := openFileForDownload(r.URL.Query().Get("path"), roots)
		if err != nil {
			handleFSError(w, err)
			return
		}
		defer f.Close()

		safeName := strings.ReplaceAll(name, `"`, "_")
		w.Header().Set("Content-Type", "application/octet-stream")
		w.Header().Set("Content-Disposition", fmt.Sprintf(`attachment; filename="%s"`, safeName))
		w.Header().Set("Content-Length", strconv.FormatInt(info.Size(), 10))
		w.Header().Set("X-Content-Type-Options", "nosniff")
		w.Header().Set("Cache-Control", "no-store")
		w.WriteHeader(http.StatusOK)
		_, _ = io.Copy(w, f)
	})

	mux.HandleFunc("POST /exec", func(w http.ResponseWriter, r *http.Request) {
		var req ExecRequest
		dec := json.NewDecoder(r.Body)
		dec.DisallowUnknownFields()
		if err := dec.Decode(&req); err != nil {
			writeJSONError(w, http.StatusBadRequest, "invalid JSON payload")
			return
		}

		user := r.Header.Get(headerUser)
		res, err := runCommand(r.Context(), req, roots, user)
		if err != nil {
			if errors.Is(err, errPathForbidden) {
				writeJSONError(w, http.StatusForbidden, err.Error())
				return
			}
			writeJSONError(w, http.StatusBadRequest, err.Error())
			return
		}
		writeJSON(w, http.StatusOK, res)
	})

	return mux
}

func handleFSError(w http.ResponseWriter, err error) {
	switch {
	case errors.Is(err, errPathForbidden):
		writeJSONError(w, http.StatusForbidden, err.Error())
	case errors.Is(err, os.ErrNotExist):
		writeJSONError(w, http.StatusNotFound, "not found")
	case errors.Is(err, os.ErrPermission):
		writeJSONError(w, http.StatusForbidden, "permission denied")
	case errors.Is(err, errIsDirectory), errors.Is(err, errNotDirectory):
		writeJSONError(w, http.StatusBadRequest, err.Error())
	case errors.Is(err, errFileTooLarge):
		writeJSONError(w, http.StatusRequestEntityTooLarge, err.Error())
	default:
		writeJSONError(w, http.StatusInternalServerError, "filesystem error")
	}
}

func main() {
	secret := strings.TrimSpace(os.Getenv("AGENT_SECRET"))
	if len(secret) < 16 {
		log.Fatal("AGENT_SECRET must be set (at least 16 characters)")
	}

	addr := strings.TrimSpace(os.Getenv("AGENT_ADDR"))
	if addr == "" {
		addr = "127.0.0.1:8787"
	}

	roots := normalizeAllowedRoots(os.Getenv("AGENT_ALLOWED_ROOTS"))
	collector := newMetricsCollector()

	rootMux := http.NewServeMux()
	// Unauthenticated minimal liveness check (no host or version info leaked).
	rootMux.HandleFunc("GET /health", func(w http.ResponseWriter, _ *http.Request) {
		writeJSON(w, http.StatusOK, map[string]bool{"ok": true})
	})
	rootMux.Handle("/", requireHMACAuth([]byte(secret), buildMux(collector, roots)))

	srv := &http.Server{
		Addr:              addr,
		Handler:           rootMux,
		ReadHeaderTimeout: 5 * time.Second,
		ReadTimeout:       15 * time.Second,
		WriteTimeout:      70 * time.Second,
		IdleTimeout:       60 * time.Second,
	}

	go func() {
		log.Printf("machine-agent %s listening on %s (roots=%v)", agentVersion, addr, roots)
		if err := srv.ListenAndServe(); err != nil && !errors.Is(err, http.ErrServerClosed) {
			log.Fatalf("server error: %v", err)
		}
	}()

	stop := make(chan os.Signal, 1)
	signal.Notify(stop, syscall.SIGINT, syscall.SIGTERM)
	<-stop

	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()
	_ = srv.Shutdown(ctx)
}
