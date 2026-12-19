# Contributing

Thank you for your interest in contributing to **Machine**!

## Development Setup

1. Fork and clone the repository.
2. Install dependencies:

   ```bash
   npm install
   ```

3. Copy `web/.env.example` to `web/.env.local` and fill in the required variables (see [README.md](README.md#quick-start) for details).
4. Start the web dev server:

   ```bash
   npm run dev
   ```

5. For the Go agent in `agent/`, run tests with Go 1.22+:

   ```bash
   npm run agent:test
   ```

## Before Opening a Pull Request

Run the full check suite locally:

```bash
npm run check
```

This runs:

- `prettier . --check` (formatting — run `npm run format` to auto-fix)
- `tsc --noEmit` (TypeScript type checking)
- `vitest run` (unit tests)

If you modified files in `agent/`, also run `npm run agent:test` and `npm run agent:build`.

## Pull Request Guidelines

- Keep changes focused and well-scoped.
- Add or update unit tests when changing logic in `web/lib/`, `web/proxy.ts`, or `agent/`.
- Follow the repository's Prettier formatting (`.prettierrc`: no semicolons, single quotes, Tailwind class sorting).
- Never commit secrets, `.env*.local` files, real hostnames/IPs, or compiled binaries.
- Ensure every non-auth API route in `web/app/api/` enforces session authentication via `getSession()`, and state-changing routes also check `isSameOriginRequest()`.

## Reporting Bugs or Suggesting Features

Open an issue on GitHub to report bugs or propose new features.

If you discover a **security vulnerability**, please do **not** open a public issue. Follow the instructions in [SECURITY.md](SECURITY.md).
