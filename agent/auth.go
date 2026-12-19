package main

import (
	"bytes"
	"crypto/hmac"
	"crypto/sha256"
	"encoding/hex"
	"io"
	"math"
	"net/http"
	"strconv"
	"strings"
	"time"
)

const (
	headerTimestamp = "X-Machine-Timestamp"
	headerSignature = "X-Machine-Signature"
	headerUser      = "X-Machine-User"

	maxClockSkew = 60 * time.Second
	maxBodyBytes = 1 << 20 // 1 MiB
)

func computeSignature(secret []byte, timestamp, method, pathWithQuery string, body []byte) string {
	bodyHash := sha256.Sum256(body)
	payload := strings.Join([]string{
		timestamp,
		strings.ToUpper(method),
		pathWithQuery,
		hex.EncodeToString(bodyHash[:]),
	}, "\n")

	mac := hmac.New(sha256.New, secret)
	mac.Write([]byte(payload))
	return hex.EncodeToString(mac.Sum(nil))
}

func verifySignature(secret []byte, timestamp, signature, method, pathWithQuery string, body []byte, now time.Time) bool {
	if len(secret) == 0 || timestamp == "" || signature == "" {
		return false
	}

	ts, err := strconv.ParseInt(timestamp, 10, 64)
	if err != nil {
		return false
	}

	skew := time.Duration(math.Abs(float64(now.Unix()-ts))) * time.Second
	if skew > maxClockSkew {
		return false
	}

	expected := computeSignature(secret, timestamp, method, pathWithQuery, body)
	provided := strings.ToLower(strings.TrimSpace(signature))
	if len(provided) != len(expected) {
		return false
	}
	return hmac.Equal([]byte(provided), []byte(expected))
}

func requireHMACAuth(secret []byte, next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		r.Body = http.MaxBytesReader(w, r.Body, maxBodyBytes)
		var body []byte
		if r.Body != nil {
			var err error
			body, err = io.ReadAll(r.Body)
			if err != nil {
				writeJSONError(w, http.StatusRequestEntityTooLarge, "request body too large")
				return
			}
			r.Body = io.NopCloser(bytes.NewReader(body))
		}

		ts := r.Header.Get(headerTimestamp)
		sig := r.Header.Get(headerSignature)
		pathWithQuery := r.URL.RequestURI()

		if !verifySignature(secret, ts, sig, r.Method, pathWithQuery, body, time.Now()) {
			writeJSONError(w, http.StatusUnauthorized, "unauthorized")
			return
		}

		next.ServeHTTP(w, r)
	})
}
