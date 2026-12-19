# Security Policy

## Supported Versions

Security fixes are applied to the latest commit on the `main` branch.

| Version | Supported |
| ------- | --------- |
| `main`  | Yes       |

## Reporting a Vulnerability

If you discover a security vulnerability in this project, please report it privately instead of opening a public issue:

1. Use **GitHub Private Vulnerability Reporting** on this repository's **Security** tab (`Security → Report a vulnerability`).
2. Include a clear description of the issue, steps to reproduce, and potential impact.

Please allow reasonable time for investigation and a fix before publicly disclosing the vulnerability.

## Security Model & Deployment Recommendations

- **Default-deny auth (web):** Every route and API handler requires a valid Google OAuth 2.0 session (PKCE + HMAC-SHA256 `HttpOnly` cookie). `ALLOWED_EMAILS` is default-deny and re-checked on every request in `web/proxy.ts` and inside every API route handler.
- **Same-origin protection:** `POST /api/exec`, `POST /api/chat`, and `POST /api/auth/logout` verify `isSameOriginRequest`. Always set `APP_URL` in production so redirects and origin checks do not rely on forwarded headers.
- **Authenticated Vercel → VM channel:** Every request from `web/` to `agent/` is signed with HMAC-SHA256 over `timestamp + method + pathWithQuery + sha256(body)` with a ±60s replay window and constant-time comparison. The agent refuses to start if `AGENT_SECRET` is shorter than 16 characters.
- **Full read-only filesystem access:** `machine-agent` runs as an unprivileged system user with `CAP_DAC_READ_SEARCH`, `ProtectSystem=strict`, and `ReadOnlyPaths` so it can browse/read files without write access or running as `root`. Note that this allows reading sensitive files (e.g. `/etc/shadow`, private keys) through the authenticated **Files** viewer and read-only AI chat.
- **Bounded shell execution:** Commands run in their own process group with a configurable timeout (default 15s, max 60s), stdout/stderr capped at 512 KB each, child cleanup on timeout, and structured audit log lines (`user`, `cwd`, `exit`, `timed_out`, `duration_ms`, `cmd`).
- **Resource limits & network isolation:** The `systemd` unit applies `GOMAXPROCS=1`, `MemoryMax=64M`, `CPUQuota=15%`, and `TasksMax=32`. Run the agent behind localhost/Docker bridge + Cloudflare Tunnel or Caddy over HTTPS, never exposed directly over plain HTTP.
- **Secrets:** Never commit `web/.env.local`, `/etc/machine-agent/agent.env`, or expose `AUTH_SECRET`, `GOOGLE_CLIENT_SECRET`, `AGENT_SECRET`, or `AI_GATEWAY_API_KEY`.
