# Azure edition

Spotlight Local runs on **Azure Container Apps** while **Firebase stays the identity and data layer**.
That is deliberate: the 270 existing accounts, 310 Firestore documents and all security rules keep
working unchanged, and only compute, media and AI moved.

## Live deployment

| Piece | Value |
| :--- | :--- |
| Canonical URL | https://www.spotlight-local.xyz |
| Apex URL | https://spotlight-local.xyz |
| Resource group / region | `sl-dev` / `eastus2` |
| Container app | `sl-app` (revision `sl-app--0000004`+) |
| Image | `slacrspotlight01.azurecr.io/spotlight-local:v6` |
| Firebase project | `your-firebase-project-id` (Auth + Firestore, billing disabled / Spark) |
| Blob | `slstore2bev7mjw4kz62`, container `media` (public read, SAS upload) |
| AI | Gemini `gemini-2.5-flash` chat + `gemini-embedding-001` (768 dims) |
| Maps | OpenStreetMap embed (`NEXT_PUBLIC_MAP_PROVIDER=osm`) |

Both hostnames are SNI-enabled with Azure-managed certificates:

- `www` - CNAME to `sl-app.ambitiousbeach-4fef4709.eastus2.azurecontainerapps.io`.
- apex - A record to the environment IP `57.167.165.59` (the environment reports a static IP).
  Container Apps accepted it with HTTP validation, so no Front Door is required. If the environment
  is ever recreated, update this A record - the CNAME on `www` does not have that constraint.

## What runs where

| Concern | Before | Now |
| :--- | :--- | :--- |
| Identity | Firebase Auth | **Unchanged** - same project, users and providers |
| Data | Firestore | **Unchanged** - same database, rules, indexes |
| Web/SSR/API | Firebase App Hosting | Azure Container Apps (Next.js standalone image) |
| Media uploads | Firebase Storage | Azure Blob via `POST /api/media/upload` (server-side SAS) |
| Chat | Gemini/Vertex | Gemini API (OpenAI-compatible endpoint) |
| Embeddings | Vertex | Gemini `gemini-embedding-001` at 768 dims |
| Maps | Google Maps | OSM embed |

`src/lib/firebase.ts#uploadFile` keeps its original signature but now posts to the Azure upload
route, so every existing call site (posts, stories, avatars, business media) works unchanged.

## Secrets on the container app

| Secret | Used by |
| :--- | :--- |
| `firebase-sa-b64` | `FIREBASE_SERVICE_ACCOUNT_BASE64`, Admin SDK (Firestore/Auth server side) |
| `gemini-key` | `GEMINI_API_KEY` |
| `blob-sas` | `AZURE_BLOB_CONTAINER_SAS_URL` |
| `message-key` | `MESSAGE_CONTENT_ENCRYPTION_KEY` (new messages only) |
| `acr-password` | Registry pull |

The runtime service account `sl-firebase-runtime@your-firebase-project-id.iam.gserviceaccount.com`
holds `roles/datastore.user`, `roles/firebaseauth.admin` and `roles/firebasestorage.admin`.

## Deploy a new image

~~~powershell
# 1. build (NEXT_PUBLIC_* are compile-time)
python -m azure.cli acr build --no-logs -r slacrspotlight01 -t spotlight-local:v7 -f Dockerfile `
  --build-arg NEXT_PUBLIC_FIREBASE_API_KEY=... `
  --build-arg NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN=your-firebase-project-id.firebaseapp.com `
  --build-arg NEXT_PUBLIC_FIREBASE_PROJECT_ID=your-firebase-project-id `
  --build-arg NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET=your-firebase-project-id.firebasestorage.app `
  --build-arg NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID=373164126157 `
  --build-arg NEXT_PUBLIC_FIREBASE_APP_ID=1:373164126157:web:e19e17b74da1611b809e84 `
  --build-arg NEXT_PUBLIC_URL=https://www.spotlight-local.xyz `
  --build-arg NEXT_PUBLIC_MAP_PROVIDER=osm `
  --build-arg NEXT_PUBLIC_FIRESTORE_FORCE_LONG_POLLING=true .

# 2. patch the template (keeps ingress, certs and secrets intact)
python -m azure.cli containerapp show -g sl-dev -n sl-app -o yaml > $env:TEMP\sl-app.yaml
node infra/patch-containerapp.mjs $env:TEMP\sl-app.yaml $env:TEMP\sl-app-patch.json --image slacrspotlight01.azurecr.io/spotlight-local:v7
$url = 'https://management.azure.com/subscriptions/9ca59322-442c-435c-a6ab-2e3ce61ff0d7/resourceGroups/sl-dev/providers/Microsoft.App/containerApps/sl-app?api-version=2024-03-01'
python -m azure.cli rest --method patch --url $url --body "@$env:TEMP\sl-app-patch.json"
~~~

`infra/patch-containerapp.mjs` owns the runtime env (Firebase project id, Gemini, AI provider,
message-key/secret refs) so a patch never drops configuration. Pass `--ollama-image` to re-attach
the self-hosted Ollama sidecar instead of Gemini.

## Firebase-side settings that matter

- Auth authorized domains include `spotlight-local.xyz` and `www.spotlight-local.xyz`.
- Firestore rules and composite indexes are deployed (`firebase deploy --only firestore:rules,firestore:indexes`).
- Billing is disabled on the Google project, so Cloud Storage is unusable - hence Blob.

## Known limits

- **Vector store is a file** (`/app/data/vector/vectors.jsonl`). It resets on revision changes; mount
  Azure Files or move to a real vector service before it matters.
- **Apex depends on the environment IP.** `www` is the safer share URL.
- **Old encrypted messages** were written with a key that is no longer retrievable (Secret Manager is
  blocked by billing). New messages use the freshly generated `message-key`.
- **Stripe, Azure Maps, and push (FCM VAPID)** are unconfigured; those features stay inert.
- **Long polling** is required: Firestore's streaming transport hits an SDK assertion
  (firebase-js-sdk #9968/#10310) with this app's listener churn.
