# Azure edition

Spotlight Local runs on **Azure** while **Firebase stays the identity and data layer**. The 270 existing
accounts, 310 Firestore documents, rules and indexes keep working; compute, media, AI, maps and the vector
index all live in Azure.

## Live deployment

| Piece | Value |
| :--- | :--- |
| Canonical URL | https://www.spotlight-local.xyz |
| Apex URL | https://spotlight-local.xyz |
| Resource group / region | `sl-dev` / `eastus2` |
| Container app | `sl-app` (single replica while the vector file is local) |
| Image | `slacrspotlight01.azurecr.io/spotlight-local:v8` |
| Firebase project | `your-firebase-project-id` (Auth + Firestore, billing disabled / Spark) |
| Azure OpenAI | `sl-ai-spotlight` - `gpt-4.1-mini` + `text-embedding-3-small` (768 dims) |
| Azure Maps | `sl-maps-spotlight` (Gen2, eastus) - place search |
| Blob | `slstore2bev7mjw4kz62`, container `media` (public read, SAS upload) |
| Vector store | local JSONL on Azure Files share `appdata` mounted at `/app/data` |

Both hostnames are SNI-enabled with managed certificates. `www` is a CNAME to the app FQDN; the apex
uses an A record to the environment IP (`57.167.165.59`) with HTTP validation. If the environment is
recreated, update the A record - `www` has no such constraint.

## What runs where

| Concern | Before (studio) | Now |
| :--- | :--- | :--- |
| Identity | Firebase Auth | **Unchanged** |
| Data | Firestore | **Unchanged** |
| Web/SSR/API | Firebase App Hosting | Azure Container Apps (Next.js standalone) |
| Chat | Gemini via Vertex | **Azure OpenAI** `gpt-4.1-mini` |
| Embeddings | Vertex | **Azure OpenAI** `text-embedding-3-small` @ 768 |
| Vector index | Pinecone | **Local JSONL store** (`src/lib/vector`), persisted on Azure Files |
| Maps (server) | Google Places | **Azure Maps** fuzzy search |
| Maps (browser) | Google Maps JS | OpenStreetMap embeds (`NEXT_PUBLIC_MAP_PROVIDER=osm`) |
| Media | Firebase Storage | Azure Blob via `POST /api/media/upload` |

`src/lib/firebase.ts#uploadFile` keeps its original signature but posts to the Azure upload route, so
posts, stories, avatars and business media all work unchanged.

## The vector store ("our own Pinecone")

`src/lib/vector/local-store.ts` is a dependency-free brute-force index: exact cosine similarity over a
JSONL file, with the same namespace/query/filter contract as Pinecone. `VECTOR_BACKEND=local` selects it;
`PINECONE_API_KEY` + `VECTOR_BACKEND=pinecone` still switches back.

- File: `/app/data/vector/vectors.jsonl`, on the Azure Files share `appdata` (read-write, 5 GiB).
- Line shape: `{"ns":"default","id":"<firestoreId>","v":[768 floats],"m":{...}}`.
- Metadata matches what `vectorSearch` reads: `type`, `content_preview` (240 chars), `latitude`,
  `longitude`, `geohash_prefix` (precision 4), `city`, `state`.
- Backfill: `node scripts/backfill-vectors.mjs data/vector/vectors.jsonl` then upload to the share.
  Only posts that are shown on the map and carry coordinates are embedded.
- `maxReplicas=1`: the file store assumes one writer. Scale out only after moving to a database.

Health reports the loaded index (`/api/health` -> `vector.totalVectors`).

## Secrets on the container app

| Secret | Used by |
| :--- | :--- |
| `firebase-sa-b64` | `FIREBASE_SERVICE_ACCOUNT_BASE64` (Firestore/Auth admin) |
| `azure-openai-key` | `AZURE_OPENAI_KEY` |
| `azure-maps-key` | `AZURE_MAPS_KEY` |
| `blob-sas` | `AZURE_BLOB_CONTAINER_SAS_URL` |
| `message-key` | `MESSAGE_CONTENT_ENCRYPTION_KEY` (new messages only) |
| `acr-password` | Registry pull |

## Deploy a new image

~~~powershell
python -m azure.cli acr build --no-logs -r slacrspotlight01 -t spotlight-local:v9 -f Dockerfile `
  --build-arg NEXT_PUBLIC_FIREBASE_API_KEY=... `
  --build-arg NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN=your-firebase-project-id.firebaseapp.com `
  --build-arg NEXT_PUBLIC_FIREBASE_PROJECT_ID=your-firebase-project-id `
  --build-arg NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET=your-firebase-project-id.firebasestorage.app `
  --build-arg NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID=373164126157 `
  --build-arg NEXT_PUBLIC_FIREBASE_APP_ID=1:373164126157:web:e19e17b74da1611b809e84 `
  --build-arg NEXT_PUBLIC_URL=https://www.spotlight-local.xyz `
  --build-arg NEXT_PUBLIC_MAP_PROVIDER=osm `
  --build-arg NEXT_PUBLIC_FIRESTORE_FORCE_LONG_POLLING=true .

python -m azure.cli containerapp show -g sl-dev -n sl-app -o yaml > $env:TEMP\sl-app.yaml
node infra/patch-containerapp.mjs $env:TEMP\sl-app.yaml $env:TEMP\sl-app-patch.json `
  --image slacrspotlight01.azurecr.io/spotlight-local:v9 --data-volume
$url = 'https://management.azure.com/subscriptions/9ca59322-442c-435c-a6ab-2e3ce61ff0d7/resourceGroups/sl-dev/providers/Microsoft.App/containerApps/sl-app?api-version=2024-03-01'
python -m azure.cli rest --method patch --url $url --body "@$env:TEMP\sl-app-patch.json"
~~~

`infra/patch-containerapp.mjs` owns runtime env, the data volume and the replica count, so a patch never
drops configuration. Pass `--ollama-image` to run the model-baked Ollama sidecar instead of Azure OpenAI.

## Branding

The app icon is a light-pin mark on a deep violet field (beam + pulse rings) in `src/app/icon.svg`,
`public/icons/*` and `src/app/apple-icon.png`. Regenerate PNGs from the SVG with `sharp`.

## Known limits

- **Old encrypted messages**: written with a key that is no longer retrievable (Secret Manager requires
  billing). They render as `[Encrypted Content]`. New messages use the rotated `message-key`.
- **Business dashboard / shoutout maps** still reference Google Maps JS; they only render with a Google
  key. The Pulse page and the main map use OSM and never load Google.
- **Stripe, Ticketmaster, push (FCM VAPID)** are unconfigured; those surfaces stay inert.
- **Long polling** is required: Firestore's streaming transport hits an SDK assertion
  (firebase-js-sdk #9968/#10310) with this app's listener churn.
- Google sign-in uses Firebase's popup with a redirect fallback; the provider is enabled and both
  `.xyz` hosts are authorized domains.
