# NEXT_STEPS - `spotlight-local-azure`

> Running document. **Last updated:** 2026-12-01

---

## Status

- **Live:** https://www.spotlight-local.xyz and https://spotlight-local.xyz (Azure Container Apps, managed TLS).
- **Identity + data:** Firebase `your-firebase-project-id` - 270 users, 310 Firestore documents, rules and
  indexes intact. No identity migration.
- **Media:** uploads go to Azure Blob (`/api/media/upload`), public read, server-side SAS.
- **AI:** Gemini 2.5 Flash + `gemini-embedding-001` (768). Ollama sidecar image exists as an alternative.
- **Maps:** OSM embed, no keys.
- **Health:** `/api/health` returns `ok` with `chat=gemini`, `embeddings=gemini`, `blob=true`.

## Done

- [x] Rebuild image with the real Firebase web config and `.xyz` public URL (v3).
- [x] Firebase Auth authorized domains for apex + `www`.
- [x] Runtime service account + Admin SDK credentials in Container Apps secrets.
- [x] Firestore streaming assertion workaround (forced long polling) + stable listener effect (v4).
- [x] Composite index for the targeted-ads query.
- [x] Azure Blob media pipeline + public read + SAS secret (v5).
- [x] Gemini chat/embeddings provider in Genkit; embeddings now honour `EMBEDDINGS_PROVIDER` (v5).
- [x] Apex hostname bound with HTTP validation and a managed certificate.
- [x] Message-encryption key rotated; per-message debug logging and key logging removed (v6).

## Next

- [ ] Mount Azure Files for `/app/data/vector` (or move vectors to AI Search) before the vector index matters.
- [ ] Recover or accept the loss of the original message-encryption key (old ciphertext shows "[Encrypted Content]").
- [ ] Configure push (FCM VAPID) or disable the registration call that logs `PushManager` errors.
- [ ] Decide whether apex should 301 to `www` (currently both serve the app).
- [ ] Optional: re-enable the Ollama sidecar (`infra/patch-containerapp.mjs --ollama-image ...`) if AI must stay in-Azure.
- [ ] Optional: Azure Maps / Stripe keys if those surfaces are needed.

## Context worth preserving

- `AZURE.md` - live architecture, secrets, deploy commands, limits.
- `infra/patch-containerapp.mjs` - authoritative runtime env + image patch.
- `infra/ollama/Dockerfile` - model-baked Ollama image (kept for fallback).
- Firebase project: `your-firebase-project-id`. Azure: `sl-dev` / `sl-app` / `sl-env`.
