# Spotlight Local

Hyper-local discovery: a live pulse of nearby posts, AI-guided place search, tribes, planners and merchant
tools — built as a Next.js app with **Firebase for identity/data** and **Azure for everything else**.

Live: <https://www.spotlight-local.xyz> · <https://spotlight-local.xyz>

![Spotlight Local icon](public/icons/icon-192x192.png)

## What it is

- **Pulse** — a local feed of posts, plans, recommendations and events, with comments, votes and media.
- **Spotlight AI** — a concierge that suggests places and plans (Azure OpenAI, grounded in local data).
- **Search** — Azure Maps discovery plus an in-app semantic index, with owner/community photos.
- **Tribes** — public or anonymous groups with invite codes, moderation and governance.
- **Planners** — daily, group and conditional itineraries; calendar and saved spots.
- **Merchant tools** — business profiles, offerings, analytics, ads and credits (Stripe-ready).
- **Wearables / Connectome** — paused. The UI shows a short "coming soon" note while the opt-in
  telemetry layer is rebuilt.

## Stack

| Layer | Choice |
| :--- | :--- |
| App | Next.js 15 (App Router), React 19, Tailwind, shadcn/ui |
| Identity | Firebase Auth (email/password, Google, anonymous guests) |
| Data | Firestore (rules + composite indexes in this repo) |
| Compute | Azure Container Apps, image built in ACR |
| AI | Azure OpenAI `gpt-4.1-mini` + `text-embedding-3-small` (768 dims) |
| Vectors | local JSONL cosine store (`src/lib/vector`), persisted on Azure Files |
| Places | Azure Maps fuzzy search; OpenStreetMap embeds in the browser |
| Media | Azure Blob via `/api/media/upload` |
| Maps key policy | no Google Maps dependency on the Pulse/search paths |

## Run it locally

```bash
# Node 22
cp .env.example .env.local     # fill Firebase web config (or use the emulators)
npm install
npm run dev                    # http://localhost:3000
```

Without a Firebase project, use the emulator suite:

```bash
npm run demo                   # preflight + emulators + dev server
```

Check <http://localhost:3000/api/health> — it reports the resolved AI, embedding, vector and map providers.

## Deploy

The live deployment is documented end to end in [DEPLOY.md](DEPLOY.md): ACR build with `NEXT_PUBLIC_*`
build args, then `infra/patch-containerapp.mjs` to apply runtime env, secrets and the Azure Files volume.
Infrastructure lives in `infra/main.bicep`.

## Scripts

| Command | Purpose |
| :--- | :--- |
| `npm run dev` | Next dev server |
| `npm run demo` | preflight checks + emulators + dev server |
| `npm run build` / `npm start` | production build / serve |
| `npm test` | Vitest (watch); `npx vitest run` for CI |
| `npm run typecheck` | `tsc --noEmit` |
| `npm run lint` | ESLint via Next |
| `npm run check-weather` | verify the OpenWeatherMap key |
| `node scripts/backfill-vectors.mjs` | re-embed map-eligible posts |

## Repository layout

```text
src/app          routes, layouts, API routes, server actions
src/features     product verticals (pulse, search, tribes, planner, messaging, business, …)
src/services     server services: maps providers, AI, vectors, Firestore access
src/lib          cross-cutting: auth wrappers, logger, rate limit, storage, cache
infra            Bicep, container-app patch script, Ollama fallback image
docs             AUDIT.md (codebase review), AI_CONTEXT.md (agent guide), archive/
```

## Documentation

- [ARCHITECTURE.md](ARCHITECTURE.md) — runtime topology, auth model, provider switches.
- [DEPLOY.md](DEPLOY.md) — Azure deployment, secrets, DNS and certificates.
- [SECURITY.md](SECURITY.md) — reporting, secret handling, threat model.
- [CONTRIBUTING.md](CONTRIBUTING.md) — setup, checks, conventions.
- [docs/AUDIT.md](docs/AUDIT.md) — full codebase audit and roadmap.
- [docs/archive/](docs/archive/) — migration notes from the original `studio` build.

## License

Code is licensed under **AGPL-3.0** (see [LICENSE](LICENSE)). The Spotlight Local name, logo, domain and
user data are not part of the licence. If you would prefer a permissive licence (Apache-2.0/MIT), change
`LICENSE` before publishing a fork.
