# NEXT_STEPS - `spotlight-local-azure`

> Running document. **Last updated:** 2026-12-01

---

## Status

- **Live:** https://www.spotlight-local.xyz and https://spotlight-local.xyz (Azure Container Apps, managed TLS).
- **Identity + data:** Firebase `your-firebase-project-id` - 270 users, 310 Firestore documents, rules and
  indexes intact. No identity migration.
- **AI:** Azure OpenAI `gpt-4.1-mini` + `text-embedding-3-small` (768). Gemini/Ollama remain as fallbacks.
- **Maps:** Azure Maps for place search; OpenStreetMap embeds in the browser (no Google Maps script).
- **Media:** Azure Blob uploads.
- **Vectors:** local JSONL store persisted on Azure Files, backfilled, one writer replica.
- **Health:** `/api/health` -> `ok`, `chat=azure`, `embeddings=azure`, `maps=azure`, `blob=true`,
  `vector.totalVectors=2`.

## Done

- [x] Real Firebase web config + Admin SDK credentials in Container Apps secrets (v3).
- [x] Firestore watch assertion workaround (long polling) + stable pulse listeners (v4).
- [x] Azure Blob media pipeline + public read + SAS secret (v5).
- [x] Message key rotation; removed per-message crypto logging (v6).
- [x] New brand icon (SVG + PNG set + maskable + apple touch icon) (v7).
- [x] Google sign-in redirect fallback + clearer auth errors (v7).
- [x] Apex hostname with managed certificate (A record + HTTP validation) (v7).
- [x] Azure OpenAI chat/embeddings provider in Genkit (v7).
- [x] Azure Maps account + `MAPS_PROVIDER=azure` (v7).
- [x] Pulse page and story backdrop use OSM; Google Maps script no longer loads on /pulse (v7).
- [x] Local vector store: metadata aligned with search, persisted on Azure Files, backfilled, stats load
      the file (v8).

## Next

- [ ] Port the business dashboard + shoutout maps from Google Maps JS to OSM/Azure Maps.
- [ ] Recover or accept the loss of the original message-encryption key.
- [ ] Configure push (FCM VAPID) or leave registration disabled.
- [ ] Decide whether apex should 301 to `www`.
- [ ] Move the vector index off the single-writer file before scaling past one replica.

## Context worth preserving

- `AZURE.md` - architecture, secrets, deploy commands, limits.
- `infra/patch-containerapp.mjs` - authoritative runtime env, data volume, replica count.
- `scripts/backfill-vectors.mjs` - re-embed map-eligible posts.
- `infra/ollama/Dockerfile` - optional self-hosted AI sidecar.
