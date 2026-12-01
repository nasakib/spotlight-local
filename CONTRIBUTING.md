# Contributing

## Setup

```bash
# Node 22
cp .env.example .env.local
npm install
npm run dev
```

Use the Firebase emulator suite (`npm run demo`) if you do not have a project. Azure OpenAI/Maps are
optional locally: set `AI_PROVIDER=ollama` / `MAPS_PROVIDER=osm` for a zero-key setup.

## Before opening a PR

```bash
npx tsc --noEmit
npx vitest run
npm run lint
npm audit --omit=dev --audit-level=high
```

CI runs the same checks plus a secret scan. Keep PRs focused and describe the user-visible change.

## Conventions

- **Server actions** must use `authedAction` (or verify an ID token explicitly) and treat the verified
  `uid` as the only trusted identity. Check ownership for anything that acts on behalf of a user/business.
- **API routes** use `requireUid` + `enforceRateLimit` from `src/lib/http/api-guard.ts`; return
  `ApiError` through `apiErrorResponse`.
- **Logging**: import `createLogger(scope)` from `src/lib/logger.ts`; do not log tokens, emails or full user ids.
- **Providers**: do not hard-code Azure/Google/Pinecone assumptions; add a branch behind the existing env
  switches instead.
- **Docs**: update `ARCHITECTURE.md` when a boundary changes; `docs/AUDIT.md` tracks known debt.

## Commits

Conventional-commit prefixes (`feat:`, `fix:`, `docs:`, `chore:`, `refactor:`, `test:`). One logical
change per commit.

## License

By contributing you agree that your contribution is licensed under the repository's AGPL-3.0 licence.
