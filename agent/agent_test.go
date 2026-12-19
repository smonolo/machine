package main

import (
	"context"
	"os"
	"path/filepath"
	"strconv"
	"testing"
	"time"
)

func TestVerifySignature(t *testing.T) {
	secret := []byte("super-secret-agent-key-12345")
	now := time.Unix(1_700_000_000, 0)
	ts := strconv.FormatInt(now.Unix(), 10)
	body := []byte(`{"command":"echo hi"}`)

	sig := computeSignature(secret, ts, "POST", "/exec", body)
	if !verifySignature(secret, ts, sig, "POST", "/exec", body, now) {
		t.Fatal("expected valid signature to pass")
	}

	if verifySignature(secret, ts, sig, "GET", "/exec", body, now) {
		t.Fatal("expected method mismatch to fail")
	}

	if verifySignature(secret, ts, sig, "POST", "/other", body, now) {
		t.Fatal("expected path mismatch to fail")
	}

	if verifySignature(secret, ts, sig, "POST", "/exec", []byte(`{}`), now) {
		t.Fatal("expected body mismatch to fail")
	}

	staleTS := strconv.FormatInt(now.Add(-2*time.Minute).Unix(), 10)
	staleSig := computeSignature(secret, staleTS, "POST", "/exec", body)
	if verifySignature(secret, staleTS, staleSig, "POST", "/exec", body, now) {
		t.Fatal("expected stale timestamp to fail")
	}
}

func TestResolveAllowedPath(t *testing.T) {
	root := t.TempDir()
	allowedFile := filepath.Join(root, "hello.txt")
	if err := os.WriteFile(allowedFile, []byte("hello"), 0o600); err != nil {
		t.Fatal(err)
	}

	got, err := resolveAllowedPath(allowedFile, []string{root})
	if err != nil {
		t.Fatalf("expected allowed path, got error: %v", err)
	}
	if got != allowedFile {
		t.Fatalf("expected %q, got %q", allowedFile, got)
	}

	traversal := filepath.Join(root, "..", "etc", "passwd")
	if _, err := resolveAllowedPath(traversal, []string{root}); err == nil {
		t.Fatal("expected traversal path to be rejected")
	}
}

func TestRunCommand(t *testing.T) {
	root := t.TempDir()
	res, err := runCommand(context.Background(), ExecRequest{
		Command: "printf 'hello world'",
		Cwd:     root,
	}, []string{root}, "dev@example.com")
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if res.Stdout != "hello world" || res.ExitCode != 0 || res.TimedOut {
		t.Fatalf("unexpected result: %+v", res)
	}
}
