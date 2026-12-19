# Security Policy

## Security Model

- **Default-deny auth (web):** Every route and API handler requires a valid Google OAuth 2.0 session (PKCE + HMAC-SHA256 `HttpOnly` cookie). `ALLOWED_EMAILS` is default-deny and re-checked on every request in `web/proxy.ts` and inside every API route handler.
- **Same-origin protection:** `POST /api/exec` and `POST /api/auth/logout` verify `isSameOriginRequest`. Set `APP_URL` in production so redirects and origin checks do not rely on forwarded headers.
- **Authenticated Vercel → VM channel:** Every request from `web/` to `agent/` is signed with HMAC-SHA256 over `timestamp + method + pathWithQuery + sha256(body)` with a ±60s replay window and constant-time comparison. The agent refuses to start if `AGENT_SECRET` is shorter than 16 characters.
- **Path confinement:** The agent resolves symlinks and rejects any file browser or `cwd` path outside `AGENT_ALLOWED_ROOTS`. Previews are capped at 512 KB and downloads at 50 MB with `Content-Disposition: attachment` and `X-Content-Type-Options: nosniff`.
- **Bounded shell execution:** Commands run with a configurable timeout (default 15s, max 60s), stdout/stderr capped at 512 KB each, and structured audit log lines (`user`, `cwd`, `exit`, `timed_out`, `duration_ms`, `cmd`).
- **Least-privilege VM user:** Run `machine-agent` as a dedicated non-root user behind localhost + Cloudflare Tunnel or Caddy, never exposed directly over plain HTTP.
