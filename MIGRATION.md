# Migration notes: `studio` -> `spotlight-local`

This repository is a fork of `studio` made deployable without paid Google APIs. `studio` itself is untouched
and backed up at `Documents\_BACKUPS\studio_2026-11-30`.

## What changed

| Subsystem | Before (`studio`) | After (`spotlight-local`) | Switch |
| :--- | :--- | :--- | :--- |
| Chat model | Gemini via Vertex | Ollama (local, OpenAI-compatible) | `AI_PROVIDER=ollama\|openrouter\|vertex` |
| Embeddings | Vertex `text-embedding-004` | Ollama `nomic-embed-text` (768 dims) | `EMBEDDINGS_PROVIDER` |
| Vector index | Pinecone | JSONL store + cosine search | `VECTOR_BACKEND=local\|pinecone` |
| Place search | Google Places | OpenStreetMap (Nominatim + Overpass) | `MAPS_PROVIDER=osm\|google` |
| Map UI | Google Maps JS | OSM iframe fallback | `NEXT_PUBLIC_MAP_PROVIDER` |
| Hosting | App Hosting (Blaze) | self-host / Docker | `DEPLOY.md` |
| Database | Firestore + Data Connect | Firestore only (free Spark) | `firebase.json` cleaned |
| Cloud SQL | provisioned | removed | - |
| Functions | deployed | moved to `legacy/functions`, not deployable | - |
| App Hosting config | `apphosting.yaml` | deleted | - |

Code seams:

- `src/lib/vector/{types,local-store,index}.ts` - the store contract and both backends.
- `src/lib/ai/provider.ts` - provider resolution + Ollama helpers.
- `src/ai/genkit.ts` - provider-agnostic Genkit client and embedder.
- `src/services/maps/{index,google,osm}.ts` - provider-agnostic place search.
- `src/components/map/osm-embed.tsx` - key-less map fallback.
- `src/app/api/health/route.ts` - provider diagnostics.

## Re-indexing is required

The old Pinecone index was built with `text-embedding-004`; the new store uses `nomic-embed-text`. **Vector
spaces are not compatible**, even though both are 768-dimensional. Existing posts must be re-embedded
(`upsertVector` with a fresh embedding) before they are searchable. Old Pinecone data is not lost; it is just
in a different space.

## Rollback

Every layer switches back by environment variable - no code change:

```powershell
AI_PROVIDER="vertex"
GOOGLE_APPLICATION_CREDENTIALS="./service-account.json"
EMBEDDINGS_PROVIDER="gemini"
VECTOR_BACKEND="pinecone"
PINECONE_API_KEY="..."
PINECONE_POSTS_INDEX="spotlight-local-posts"
MAPS_PROVIDER="google"
NEXT_PUBLIC_MAP_PROVIDER="google"
GOOGLE_MAPS_API_KEY="..."
NEXT_PUBLIC_GOOGLE_MAPS_API_KEY="..."
```

The only irreversible step is deleting the Cloud SQL instance; nothing in the app imported Data Connect, so
there is no application data to lose.

## Cost after migration (pilot scale, ~200 users)

| Item | Before | After |
| :--- | ---: | ---: |
| Cloud SQL | $10-50/mo | $0 |
| Cloud Run (minInstances=1) | $35-55/mo | $0 (self-hosted) |
| Pinecone | $0-70/mo | $0 |
| Gemini | usage | $0 (local GPU) |
| Maps | usage | $0 (OSM) |
| Firebase Spark | - | $0 |
| **Total** | **$45-175+/mo** | **$0-5/mo** (electricity excluded) |
