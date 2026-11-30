# Spotlight Local — Azure edition

> Azure-deployable build. See [`AZURE.md`](AZURE.md) for status, infrastructure and the remaining
> data/auth port. The local-first edition lives in `../spotlight-local`.

Hyper-local discovery: a weather-aware map, community shoutouts, an AI local guide, and merchant tools.

This is the **deployable edition**: it runs on a free Firebase project (or entirely local emulators), a local
LLM, a local vector index, and OpenStreetMap. No Pinecone. No Gemini bill. No App Hosting. No Cloud SQL.

---

## Two ways to run it

| Mode | What you need | Cost |
| :--- | :--- | :--- |
| **Demo (recommended)** | Node 22, Ollama, a free Firebase Spark project | $0 |
| **Offline** | the above + Java (Firebase emulators) | $0 |

Full walkthrough: [`DEMO.md`](DEMO.md). Deployment: [`DEPLOY.md`](DEPLOY.md).
What changed from the original `studio` build and how to roll back: [`MIGRATION.md`](MIGRATION.md).

## Quick start

```powershell
cp .env.demo.example .env.local     # fill NEXT_PUBLIC_FIREBASE_* from your Firebase project
ollama pull qwen2.5:7b
ollama pull nomic-embed-text
npm install
npm run demo                        # preflight + next dev
```

Then open <http://localhost:3000> and check <http://localhost:3000/api/health>.

## Architecture

```text
Browser (Next.js 15 / React 19)
   |-- Firebase Auth / Firestore / Storage   (free Spark tier, or emulators)
   |-- OpenStreetMap embed                    (free map fallback)
   |
Next.js server (self-hosted)
   |-- Chat ......... Ollama (OpenAI-compatible, :11434)   [AI_PROVIDER]
   |-- Embeddings ... Ollama nomic-embed-text, 768 dims    [EMBEDDINGS_PROVIDER]
   |-- Vectors ...... local JSONL store (data/vector)      [VECTOR_BACKEND]
   |-- Places ....... OpenStreetMap Nominatim + Overpass   [MAPS_PROVIDER]
   '-- Payments ..... Stripe (test mode)
```

Every boundary is an environment switch. Set `AI_PROVIDER=vertex`, `VECTOR_BACKEND=pinecone`, or
`MAPS_PROVIDER=google` and the original managed services come back without code changes.

## Scripts

| Command | Purpose |
| :--- | :--- |
| `npm run demo` | preflight checks + dev server |
| `npm run dev` | dev server without preflight |
| `npm run build` / `npm start` | production build / serve |
| `npm run typecheck` | `tsc --noEmit` |
| `npm test` | Vitest suite |
| `npm run test:vector` | local vector store tests |

## Known limitations in this edition

- OSM places have **no reviews, star ratings or photos** (the AI writes a short description from OSM tags instead).
- The OSM map is an embedded iframe: no custom markers or click handlers. Google mode keeps the full map UI.
- Background Cloud Functions (push notifications, moderation triggers) are **not** deployed. Post vectorisation
  was moved inline on publish, so local search works without them.
- `.env.local` in this repo is a build-test placeholder. Replace it before any real deployment.

See [`DEMO.md`](DEMO.md#limitations) for the full list and workarounds.
