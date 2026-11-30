# Contributing to Spotlight Local

## Getting Started

1. Clone the repo and install dependencies:
   ```bash
   npm ci
   ```
2. Copy `.env.example` to `.env.local` and fill in your credentials (see `docs/DEVELOPMENT.md`).
3. Run `npm run dev` to start the dev server.

## Branch Strategy

- **`production`** — Auto-deploys to Firebase App Hosting via GitHub Actions
- Feature branches — Create PRs against `production`

## Before Submitting a PR

1. **Build**: `npm run build` — must pass with no errors
2. **Lint**: `npm run lint` — fix all lint warnings/errors
3. **Test**: `npx vitest run` — all tests must pass
4. **No secrets**: Never commit API keys, service account files, or credentials to source control

## Code Conventions

- Use TypeScript for all new files
- Follow the App Router pattern: routes in `src/app/`, features in `src/features/`, shared code in `src/shared/`
- Server-side code uses `'use server'` directive (only for actual Server Actions)
- Client components use `'use client'` directive
- Sanitize user input: `sanitize-html` on server, `dompurify` on client
- Follow the async flow contract in `docs/expected-flow.md`

## Security

- **`.env.local`** and **`service-account-file.json`** are gitignored — keep it that way
- Public `NEXT_PUBLIC_*` vars can go in `.env.production`
- All other secrets must be set via GitHub Secrets or hosting environment variables
- See `docs/DEPLOYMENT.md` for the full list of required secrets
