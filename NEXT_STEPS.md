# NEXT_STEPS

> Last updated: 2026-12-01. Full review and roadmap: [docs/AUDIT.md](docs/AUDIT.md).

## Where it stands

- **Live:** https://www.spotlight-local.xyz and https://spotlight-local.xyz (Azure Container Apps, managed TLS).
- **Data:** Firebase Auth + Firestore unchanged; rules and composite indexes in this repo.
- **AI / places / media:** Azure OpenAI, Azure Maps, Azure Blob. Vectors in the local JSONL store on Azure Files.
- **Security:** all public API routes require a Firebase ID token and are rate-limited; the `requireUser`
  stub is gone; CI runs typecheck, tests, audit and a secret scan.
- **Tests:** 197 passing (44 files). Typecheck and lint clean (lint has warnings only).
- **Docs:** README, ARCHITECTURE, DEPLOY, SECURITY, CONTRIBUTING, CODE_OF_CONDUCT, docs/AUDIT.

## Open items

- [ ] **Stripe keys** in the environment are rejected by Stripe (401). Wallet credits, tribe sponsorship and
      checkout need valid `sk`/`pk` keys plus a `whsec_` webhook secret for `/api/webhooks/stripe`.
- [ ] Apex DNS is an A record to the environment IP; move to Front Door/CNAME flattening before relying on it.
- [ ] Vector store is a single-writer file (maxReplicas=1); migrate to Postgres/pgvector or AI Search to scale.
- [ ] Google Maps surfaces (business pulse-deals, shoutout map) are the only remaining Google dependencies;
      port them to OSM or accept a Google key.
- [ ] Dependency pruning (uuid, @notionhq/client, posthog-react-native, @stripe/stripe-js) needs a clean
      `npm install` to regenerate the lockfile.
- [ ] Staging environment (second app + Firebase project) before schema/rules changes.
- [ ] Wearables/Connectome rebuild behind an explicit opt-in.

## Keys still needed

| Key | Why |
| :--- | :--- |
| Stripe secret + publishable + webhook secret | payments and credits |
| Google Maps key (optional) | only the two remaining Google map surfaces |
