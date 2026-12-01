# Architecture

```text
Browser (Next.js 15 App Router, React 19)
  │  Firebase ID token (client SDK)
  ├─ Firebase Auth ................ email/password, Google, anonymous guests
  ├─ Firestore .................... public feed reads; all writes via server actions
  ├─ OpenStreetMap iframe ......... maps (no key)
  └─ /api/* ....................... media upload, checkout, photo proxy, location, health
        │
Azure Container Apps (single replica while the vector store is a file)
        ├─ Next.js server ........ SSR, server actions, API routes
        ├─ Azure OpenAI .......... gpt-4.1-mini (chat) + text-embedding-3-small (768)
        ├─ Azure Maps ............ place discovery + geocoding
        ├─ Azure Blob ............ media (public read, SAS write)
        ├─ Azure Files ........... /app/data/vector/vectors.jsonl (local vector index)
        └─ App Insights .......... logs and traces
```

## Identity and data

Firebase is deliberate: the product shipped with Firebase Auth + Firestore and the migration kept both
rather than moving 270 accounts and 310 documents to Entra/Cosmos. The app never trusts the client:

- The browser obtains a Firebase **ID token**.
- Server actions wrapped in `authedAction` (`src/lib/authed-action.ts`) verify it with the Admin SDK and
  pass the verified `uid` as the first argument. Client-supplied ids are only used as *targets*, and
  ownership is checked server-side (`src/lib/actor-auth.ts`).
- API routes use `src/lib/http/api-guard.ts` (`requireUid`, `enforceRateLimit`, `ApiError`).
- Firestore rules allow public reads for feed content and **deny all client writes** for social objects;
  writes go through server actions using the Admin SDK, which bypasses rules by design.

## Providers (every boundary is an env switch)

| Subsystem | Env | Options |
| :--- | :--- | :--- |
| Chat | `AI_PROVIDER` | `azure` (default), `gemini`, `openrouter`, `ollama`, `vertex` |
| Embeddings | `EMBEDDINGS_PROVIDER` | `azure`, `gemini`, `openrouter`, `ollama` |
| Vector store | `VECTOR_BACKEND` | `local` (default), `pinecone` |
| Places | `MAPS_PROVIDER` | `azure` (default), `osm`, `google` |
| Browser map | `NEXT_PUBLIC_MAP_PROVIDER` | `osm` (default), `google` |

The Azure OpenAI integration is a native Genkit model (`src/ai/genkit.ts`) because the Azure endpoint needs
an `api-key` header rather than `Authorization: Bearer`.

## Vector index

`src/lib/vector/local-store.ts` is a dependency-free cosine index over JSONL
(`{"ns","id","v","m"}` lines). Metadata stores `type`, a 240-char preview, coordinates, geohash prefix and
city so `vectorSearch` can filter. On Container Apps the file lives on an Azure Files share mounted at
`/app/data`, which is why the app runs `maxReplicas=1`. `scripts/backfill-vectors.mjs` re-embeds posts.

## Media

`src/lib/firebase.ts#uploadFile` keeps its historical signature but POSTs to `/api/media/upload`, which
verifies the ID token, validates MIME/size and writes to Blob with a server-held SAS. The browser never
sees the SAS.

## Search and imagery

Azure Maps returns POIs without ratings or photos. The UI resolves imagery in this order: owner-uploaded
business photos → Wikipedia/Wikimedia Commons by name (cached) → a deterministic branded cover. Reviews and
ratings are intentionally community-only; there is no Google/Yelp dependency.

## Realtime

Firestore `onSnapshot` drives the feed and messages with **forced long polling**
(`NEXT_PUBLIC_FIRESTORE_FORCE_LONG_POLLING`). This is a workaround for firebase-js-sdk issues #9968/#10310,
which the app's listener churn reliably triggered. Remove it only after the SDK fix is verified.

## Operational constraints

- One Container App replica because of the JSONL vector file. Move to Postgres/pgvector or AI Search to scale.
- Apex DNS is an A record to the environment IP; `www` is a CNAME and survives environment recreation.
- No staging environment yet — changes are validated by CI and a local emulator run.
- The wearables/Connectome UI is disabled; its services remain in the tree for a future opt-in rebuild.
