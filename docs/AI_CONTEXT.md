# AI agent context

Short orientation for coding agents. Humans should start at [README.md](../README.md).

## What this is

Next.js 15 app (App Router, React 19, TypeScript) with Firebase Auth/Firestore and Azure-hosted compute,
AI (Azure OpenAI), places (Azure Maps) and media (Blob). The vector index is a local JSONL cosine store on
Azure Files. Live at <https://www.spotlight-local.xyz>.

## Commands

```bash
npx tsc --noEmit        # typecheck
npx vitest run          # full suite (197 tests, ~2 min)
npm run lint            # eslint via next
npm run dev             # dev server
```

## Invariants

1. **Identity**: server actions use `authedAction` and the verified `uid`; never trust a client-supplied id
   for the acting user. `requireUser` was removed on purpose — do not reintroduce a stub.
2. **API routes**: use `src/lib/http/api-guard.ts` (`requireUid`, `enforceRateLimit`).
3. **Providers**: Azure is the default (`AI_PROVIDER=azure`, `EMBEDDINGS_PROVIDER=azure`,
   `MAPS_PROVIDER=azure`). Ollama/Gemini/OSM are supported fallbacks; do not hard-code Azure.
4. **Vectors**: `src/lib/vector` is the backend seam; metadata keys must match what
   `services/server/vector/search.ts` reads (`type`, `content_preview`, `latitude`, `longitude`,
   `geohash_prefix`).
5. **Firestore**: public reads for feed content, all client writes denied. Server writes use the Admin SDK,
   so ownership checks belong in code.
6. **Firestore realtime** uses forced long polling — a deliberate workaround for firebase-js-sdk
   #9968/#10310. Do not remove without verifying the fix.
7. **Config**: deploy-time values come from `.env.deploy` (gitignored) via `infra/patch-containerapp.mjs`.
   Never commit real project ids, keys or `.firebaserc`.

## Where things live

- `src/app/api/*` — 11 routes (health, media, checkout, stripe webhook, place photo, location, …).
- `src/features/*` — product verticals; server actions live beside their feature.
- `src/services/server/*` — Firestore access, social, commerce, vectors.
- `src/lib/*` — auth wrappers, logger, rate limit, storage, cache.
- `infra/` — Bicep, container-app patch script, optional Ollama image.
- `docs/AUDIT.md` — known debt, prioritized roadmap.

## Gotchas

- `node_modules` in this checkout is a junction to a sibling project; `npm ci` in Docker is the real install.
- The root `package.json` requires Node 22.
- Tests mock Firebase heavily; UI smoke tests assert current copy ("Spotlight AI", "Locality").
- The wearables/Connectome UI is intentionally disabled; services remain for a future rebuild.
