# Machine

Minimal virtual machine monitoring, file system explorer, and shell console — designed to deploy the web app on **Vercel** while talking to a tiny, zero-dependency **Go agent** running on your VM.

## Architecture

```
Browser → Vercel (Next.js 16 + Google OAuth + ALLOWED_EMAILS)
              ↓ HTTPS + HMAC-SHA256 signed requests (±60s replay window)
          Caddy / Cloudflare Tunnel
              ↓ localhost (127.0.0.1:8787)
          VM Go Agent (agent/) — /metrics, /fs/list, /fs/read, /fs/download, /exec
```

- **`web/`**: Next.js 16 App Router, React 19, TypeScript, Tailwind CSS v4, Prettier, Vitest. Protected by Google OAuth 2.0 (PKCE + HMAC-SHA256 signed `HttpOnly` cookies) with default-deny `ALLOWED_EMAILS` re-checked on every request.
- **`agent/`**: Zero-dependency Go HTTP server with HMAC-SHA256 request verification, path confinement (`AGENT_ALLOWED_ROOTS`), bounded timeouts, output size caps, and command audit logging.

## Quick Start

### 1. Run the Go agent on your VM

Clone the repository on your VM and run the installer (it installs Go if missing, runs tests, builds the binary, generates `AGENT_SECRET` on first run, and configures `systemd`):

```bash
sudo ./agent/install.sh
```

Re-running `git pull && sudo ./agent/install.sh` safely updates the binary while keeping your existing `/etc/machine-agent/agent.env`. To completely remove the agent, service, config, and user:

```bash
sudo ./agent/uninstall.sh
```

Expose `127.0.0.1:8787` over HTTPS using **Cloudflare Tunnel** (zero inbound ports open) or **Caddy**.

### 2. Run the Next.js app locally

```bash
cp web/.env.example web/.env.local
# Fill in AGENT_URL, AGENT_SECRET, GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, AUTH_SECRET, ALLOWED_EMAILS
npm install
npm run dev
```

### 3. Deploy `web/` on Vercel

1. Set the Vercel project **Root Directory** to `web`.
2. Add the environment variables from [web/.env.example](web/.env.example) (including `APP_URL` set to your production origin).
3. Add `https://your-domain.com/api/auth/callback` to your Google OAuth authorized redirect URIs.

## Scripts

| Command               | Description                                          |
| --------------------- | ---------------------------------------------------- |
| `npm run dev`         | Start the Next.js dev server                         |
| `npm run build`       | Build the Next.js app                                |
| `npm run check`       | Run Prettier check, TypeScript typecheck, and Vitest |
| `npm run format`      | Format files with Prettier                           |
| `npm run agent:build` | Cross-compile the Go agent binary for `linux/amd64`  |
| `npm run agent:test`  | Run Go unit tests for the agent                      |

## Security Notes

See [SECURITY.md](SECURITY.md) for the security model, hardening checklist, and how to report vulnerabilities.

## Contributing

Contributions are welcome! Please read [CONTRIBUTING.md](CONTRIBUTING.md) and our [Code of Conduct](CODE_OF_CONDUCT.md) before opening an issue or pull request.

## License

Licensed under the [MIT License](LICENSE).
