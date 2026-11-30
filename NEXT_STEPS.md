# NEXT_STEPS — `spotlight-local-azure`

> Running document. Update it when you finish something, not when you remember.
> **Last updated:** 2026-11-30 · **Owner:** Najmos Sakib · **Plan:** [../_PORTFOLIO/AZURE_MIGRATION_PLAN.md](../_PORTFOLIO/AZURE_MIGRATION_PLAN.md)

---

## Status

- **Phase 1 (foundation) — done:** Azure Maps, Azure OpenAI embeddings, Blob adapter, Firestore→Cosmos
  converter, Bicep foundation, GitHub Actions pipeline, health diagnostics. 17 Azure tests passing.
- **Phase 2 (identity + data) — not started:** the app still authenticates and stores data through Firebase.
- **Blocking:** `spotlight-local.info` is on `clientHold` at Squarespace; the app cannot be exposed on it yet.

## Do next (in order)

- [ ] **P0 — validate the infrastructure template.** `az bicep build --file infra/main.bicep` (no az/bicep on
      the authoring machine). Fix schema drift, then `az deployment group what-if`.
- [ ] **P0 — deploy to a scratch subscription/resource group** (`sl-dev`) and confirm `/api/health` reports
      `maps: azure`, `embeddings: azure`, and the Blob flag true.
- [ ] **P1 — Cosmos data layer.** Add `/api/data/*` routes behind the existing `services/server/*` interfaces;
      start with `social_posts` and `users` (the two the UI needs first).
- [ ] **P1 — import the export.** Run `node scripts/firestore-to-cosmos.mjs <export> <out>` against
      `_BACKUPS/firestore-rest-2026-11-30`, then bulk-import into the `spotlight` database.
- [ ] **P1 — Entra External ID.** Tenant, app registration, MSAL on the client, token validation on the server.
- [ ] **P1 — decide the password path:** forced reset vs lazy migration using the exported Firebase hashes.
- [ ] **P2 — realtime.** Replace `onSnapshot` with SignalR (`sl-signalr` in Bicep) or SSE.
- [ ] **P2 — wire Blob into the upload UI** (replace the Firebase Storage calls).
- [ ] **P2 — persistent vector volume** (Azure Files mount) or move to Azure AI Search.
- [ ] **P2 — wire Azure OpenAI chat** into Genkit, or keep Ollama in a container/VM.

## Decisions already made

- Container Apps (scale to zero) over App Service; ACR Basic.
- Cosmos DB for NoSQL, free tier, `/id` partition key, one container per collection.
- Azure Maps for places; OSM for the map tiles (no reviews either way).
- Azure OpenAI `text-embedding-3-small` at 768 dimensions to match the existing index.
- Keep the local-first edition untouched; this is a parallel build.

## Open questions

- Cosmos subcollections as `_parentPath` field (current converter) or as separate containers per parent type?
- SignalR free tier caps at 20 concurrent connections — enough only for a demo.
- Do we keep the JSONL vector store on Azure, or move to AI Search before the pilot?
- Is `gpt-4o-mini` acceptable for the concierge, or does quality require a larger deployment?

## Context worth preserving

- `AZURE.md` — architecture, deploy commands, domain cutover, cost.
- `infra/main.bicep` — the whole foundation in one file; outputs give FQDN, Cosmos endpoint, NS records.
- `scripts/firestore-to-cosmos.mjs` — tested converter; handles maps, arrays, timestamps, geopoints.
- The local edition at `../spotlight-local` remains the working demo; do not break it.

## Change log

| Date | Change |
| :--- | :--- |
| 2026-11-30 | Azure edition created from `spotlight-local`; providers, infra, pipeline, converter, docs |
