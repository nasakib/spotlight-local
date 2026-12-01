# Deploy

Live target: `sl-app` in `sl-dev` (eastus2), image `<acr-name>.azurecr.io/spotlight-local:<tag>`.

## 1. Prerequisites

- Azure CLI logged in (`python -m azure.cli` if `az` is not on PATH), access to `sl-dev`.
- Firebase project with Auth + Firestore (or the emulators for a local run).
- Values for the runtime config in `.env.deploy` (copy `.env.deploy.example`). It is gitignored; the
  tracked defaults are placeholders.

```text
NEXT_PUBLIC_URL, NEXT_PUBLIC_FIREBASE_*   # Firebase web config (public)
AZURE_OPENAI_ENDPOINT                     # per-resource endpoint
```

## 2. Build the image

`NEXT_PUBLIC_*` are inlined at build time, so they must be passed as build args:

```powershell
python -m azure.cli acr build --no-logs -r <acr-name> -t spotlight-local:v15 -f Dockerfile `
  --build-arg NEXT_PUBLIC_FIREBASE_API_KEY=$env:NEXT_PUBLIC_FIREBASE_API_KEY `
  --build-arg NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN=$env:NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN `
  --build-arg NEXT_PUBLIC_FIREBASE_PROJECT_ID=$env:NEXT_PUBLIC_FIREBASE_PROJECT_ID `
  --build-arg NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET=$env:NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET `
  --build-arg NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID=$env:NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID `
  --build-arg NEXT_PUBLIC_FIREBASE_APP_ID=$env:NEXT_PUBLIC_FIREBASE_APP_ID `
  --build-arg NEXT_PUBLIC_URL=https://www.spotlight-local.xyz `
  --build-arg NEXT_PUBLIC_MAP_PROVIDER=osm `
  --build-arg NEXT_PUBLIC_FIRESTORE_FORCE_LONG_POLLING=true .
```

## 3. Apply runtime config

`infra/patch-containerapp.mjs` reads `.env.deploy`, keeps ingress/certs/secrets intact and only patches
the template:

```powershell
python -m azure.cli containerapp show -g sl-dev -n sl-app -o yaml > $env:TEMP\sl-app.yaml
node infra/patch-containerapp.mjs $env:TEMP\sl-app.yaml $env:TEMP\sl-app-patch.json `
  --image <acr-name>.azurecr.io/spotlight-local:v15 --data-volume

$sub = (python -m azure.cli account show --query id -o tsv)
$url = "https://management.azure.com/subscriptions/$sub/resourceGroups/sl-dev/providers/Microsoft.App/containerApps/sl-app?api-version=2024-03-01"
python -m azure.cli rest --method patch --url $url --body "@$env:TEMP\sl-app-patch.json"
```

`--data-volume` mounts the `appdata` Azure Files share at `/app/data` for the vector store and pins
`maxReplicas=1`. Omit it only if you have moved vectors elsewhere.

## 4. Secrets

Set once (values are never committed):

```powershell
python -m azure.cli containerapp secret set -g sl-dev -n sl-app --secrets `
  firebase-sa-b64=<base64 service-account JSON> `
  azure-openai-key=<key> azure-maps-key=<key> `
  blob-sas=<container SAS URL> message-key=<base64 32 bytes> `
  openweather-key=<key> ticketmaster-key=<key> ticketmaster-secret=<key>
```

`patch-containerapp.mjs` wires those secrets to `FIREBASE_SERVICE_ACCOUNT_BASE64`,
`AZURE_OPENAI_KEY`, `AZURE_MAPS_KEY`, `AZURE_BLOB_CONTAINER_SAS_URL`,
`MESSAGE_CONTENT_ENCRYPTION_KEY`, `OPENWEATHERMAP_API_KEY`, `TICKETMASTER_*`.

For Stripe (wallet/credits) also set `STRIPE_SECRET_KEY`, `NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY` as a build
arg, and `STRIPE_WEBHOOK_SECRET` for the endpoint `/api/webhooks/stripe`. Unsigned webhooks are rejected in
production.

## 5. DNS and certificates

- `www` → CNAME to the app FQDN, bound with `az containerapp hostname add/bind` (managed certificate).
- apex → A record to the environment IP with HTTP validation (see `AZURE.md` for the original run). This
  is environment-specific; prefer Front Door or CNAME flattening if the environment may be recreated.

## 6. Verify

```powershell
python -m azure.cli containerapp revision list -g sl-dev -n sl-app -o table
curl https://www.spotlight-local.xyz/api/health
```

`/api/health` should report `status: ok`, `chat: azure`, `embeddings: azure`, `maps: azure`,
`blob: true` and the loaded vector count.

## 7. Rollback

Re-run step 3 with the previous image tag. Revisions are single-mode; the old image remains in ACR and the
Azure Files share is unaffected.
