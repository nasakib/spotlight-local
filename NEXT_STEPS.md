# NEXT_STEPS - `spotlight-local-azure`

> Running document. **Last updated:** 2026-12-01
>
> Full codebase review, security findings, OSS recommendation and the 3-sprint plan: [`docs/AUDIT.md`](docs/AUDIT.md).

---

## Status

- **Live:** https://www.spotlight-local.xyz and https://spotlight-local.xyz.
- **Identity + data:** Firebase `your-firebase-project-id` (Auth + Firestore) unchanged.
- **AI:** Azure OpenAI `gpt-4.1-mini` + `text-embedding-3-small` (768).
- **Places:** Azure Maps search; imagery resolved from Wikipedia/Wikimedia Commons with a branded cover fallback.
- **Media:** Azure Blob uploads.
- **Vectors:** local JSONL store on Azure Files, backfilled, one writer replica.
- **Wearables:** hidden. Nav entries and the Connectome card are gone; Pulse shows a short "coming soon" note.

## Working today

- [x] Email signup / signin, Google signin (popup + redirect fallback).
- [x] Pulse feed, post create, comments, votes.
- [x] Tribe create (join still needs an invite code for anonymous tribes).
- [x] AI concierge and semantic search (Azure OpenAI + local vectors).
- [x] Azure Maps place search with real images when Wikimedia has one.
- [x] Media uploads to Blob.
- [x] Weather (OpenWeatherMap) and Ticketmaster events keys wired.
- [x] Push VAPID key wired; permission prompt still user-initiated.

## Blocked / needs keys

- [ ] **Stripe keys** currently return 401. Wallet credits, tribe sponsorship and checkout need valid
      `sk_live`/`pk_live` (or test) keys plus a webhook signing secret.
- [ ] **Google Maps key** returns REQUEST_DENIED (referrer-restricted). Only the business pulse-deals
      map and the unused shoutout map still reference Google; the rest is OSM.

## Next

- [ ] Swap the remaining Google map surfaces for OSM/Azure Maps.
- [ ] Recover or accept the loss of the original message-encryption key.
- [ ] Move the vector index off the single-writer file before scaling past one replica.

## Context

- `AZURE.md` - architecture, secrets, deploy commands, limits.
- `infra/patch-containerapp.mjs` - runtime env, data volume, replica count.
- `scripts/backfill-vectors.mjs` - re-embed map-eligible posts.
