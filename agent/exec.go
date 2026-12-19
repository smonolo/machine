package main

import (
	"bytes"
	"context"
	"errors"
	"log"
	"os/exec"
	"strings"
	"sync"
	"syscall"
	"time"
)

const (
	defaultExecTimeout = 15 * time.Second
	maxExecTimeout     = 60 * time.Second
	maxExecOutputBytes = 512 * 1024 // 512 KiB per stream
)

type ExecRequest struct {
	Command        string `json:"command"`
	Cwd            string `json:"cwd"`
	TimeoutSeconds int    `json:"timeoutSeconds"`
}

type ExecResult struct {
	Command    string `json:"command"`
	Cwd        string `json:"cwd"`
	Stdout     string `json:"stdout"`
	Stderr     string `json:"stderr"`
	ExitCode   int    `json:"exitCode"`
	TimedOut   bool   `json:"timedOut"`
	Truncated  bool   `json:"truncated"`
	DurationMs int64  `json:"durationMs"`
}

type limitedBuffer struct {
	mu        sync.Mutex
	buf       bytes.Buffer
	limit     int
	truncated bool
}

func (lb *limitedBuffer) Write(p []byte) (int, error) {
	lb.mu.Lock()
	defer lb.mu.Unlock()

	remaining := lb.limit - lb.buf.Len()
	if remaining <= 0 {
		lb.truncated = true
		return len(p), nil
	}
	if len(p) > remaining {
		lb.buf.Write(p[:remaining])
		lb.truncated = true
		return len(p), nil
	}
	return lb.buf.Write(p)
}

func (lb *limitedBuffer) String() string {
	lb.mu.Lock()
	defer lb.mu.Unlock()
	return lb.buf.String()
}

func (lb *limitedBuffer) WasTruncated() bool {
	lb.mu.Lock()
	defer lb.mu.Unlock()
	return lb.truncated
}

func runCommand(ctx context.Context, req ExecRequest, roots []string, userEmail string) (ExecResult, error) {
	command := strings.TrimSpace(req.Command)
	if command == "" {
		return ExecResult{}, errors.New("command is required")
	}

	cwd := ""
	if strings.TrimSpace(req.Cwd) != "" {
		resolved, err := resolveAllowedPath(req.Cwd, roots)
		if err != nil {
			return ExecResult{}, err
		}
		cwd = resolved
	} else if len(roots) > 0 {
		cwd = roots[0]
	}

	timeout := defaultExecTimeout
	if req.TimeoutSeconds > 0 {
		t := time.Duration(req.TimeoutSeconds) * time.Second
		if t > maxExecTimeout {
			t = maxExecTimeout
		}
		timeout = t
	}

	cmdCtx, cancel := context.WithTimeout(ctx, timeout)
	defer cancel()

	cmd := exec.CommandContext(cmdCtx, "/bin/sh", "-c", command)
	// Place command in its own process group so timeouts kill any child processes cleanly.
	cmd.SysProcAttr = &syscall.SysProcAttr{Setpgid: true}
	cmd.Cancel = func() error {
		if cmd.Process == nil {
			return nil
		}
		return syscall.Kill(-cmd.Process.Pid, syscall.SIGKILL)
	}
	if cwd != "" {
		cmd.Dir = cwd
	}

	stdout := &limitedBuffer{limit: maxExecOutputBytes}
	stderr := &limitedBuffer{limit: maxExecOutputBytes}
	cmd.Stdout = stdout
	cmd.Stderr = stderr

	start := time.Now()
	err := cmd.Run()
	duration := time.Since(start)

	exitCode := 0
	timedOut := errors.Is(cmdCtx.Err(), context.DeadlineExceeded)
	if err != nil {
		var exitErr *exec.ExitError
		if errors.As(err, &exitErr) {
			exitCode = exitErr.ExitCode()
		} else {
			exitCode = -1
		}
	}

	log.Printf("exec user=%q cwd=%q exit=%d timed_out=%t duration_ms=%d cmd=%q",
		userEmail, cwd, exitCode, timedOut, duration.Milliseconds(), command)

	return ExecResult{
		Command:    command,
		Cwd:        cwd,
		Stdout:     stdout.String(),
		Stderr:     stderr.String(),
		ExitCode:   exitCode,
		TimedOut:   timedOut,
		Truncated:  stdout.WasTruncated() || stderr.WasTruncated(),
		DurationMs: duration.Milliseconds(),
	}, nil
}
