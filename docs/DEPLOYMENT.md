# Deployment Guide

This document covers deploying Spotlight Local to Firebase App Hosting via GitHub Actions CI/CD or manual CLI.

## Prerequisites

- Node.js ≥ 20 (CI uses Node 24)
- Firebase CLI (`npm install -g firebase-tools`)
- A Firebase project on the **Blaze** (pay-as-you-go) plan
- The following GCP APIs enabled: Places API, Geocoding API, Vertex AI API, Cloud SQL Admin API

## Environment Variables

### Public (client-side) — safe to commit in `.env.production`

| Variable | Description |
|---|---|
| `NEXT_PUBLIC_FIREBASE_API_KEY` | Firebase Web API key |
| `NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN` | Firebase Auth domain |
| `NEXT_PUBLIC_FIREBASE_PROJECT_ID` | Firebase project ID |
| `NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET` | Firebase Storage bucket |
| `NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID` | FCM sender ID |
| `NEXT_PUBLIC_FIREBASE_APP_ID` | Firebase app ID |
| `NEXT_PUBLIC_FIREBASE_MEASUREMENT_ID` | Google Analytics measurement ID |

### Secret (server-side) — **never** commit these; set in GitHub Secrets / hosting env

| Variable | Description |
|---|---|
| `NEXT_PUBLIC_GOOGLE_MAPS_API_KEY` | Browser-restricted Maps API key |
| `NEXT_PUBLIC_GOOGLE_API_KEY` | Browser-restricted Google API key |
| `GOOGLE_MAPS_API_KEY` | Server-restricted Maps API key |
| `OPENWEATHERMAP_API_KEY` | OpenWeatherMap API key |
| `VERTEX_API_KEY` | Vertex AI API key (optional; alternative to service-account/ADC auth) |
| `FIREBASE_SERVICE_ACCOUNT` | Raw JSON service account (option A) |
| `FIREBASE_SERVICE_ACCOUNT_B64` | Base64-encoded service account (option B, recommended for CI) |
| `FIREBASE_SERVICE_ACCOUNT_BASE64` | Base64-encoded service account (alternate secret name also supported in CI) |

## GitHub Actions CI/CD

The workflow file is `.github/workflows/app-hosting-release.yml`. It triggers on every push to the `production` branch.

### Required GitHub Secrets

Set these in **Settings → Secrets and variables → Actions**:

1. **`FIREBASE_SERVICE_ACCOUNT_B64`** (recommended) — Base64-encoded service account JSON:
   ```bash
   base64 < service-account-file.json | tr -d '\n'
   ```
   Paste the output as the secret value.

2. **`FIREBASE_SERVICE_ACCOUNT_BASE64`** (alternative) — same value as above, if you prefer this variable name.

3. **`FIREBASE_SERVICE_ACCOUNT`** (alternative) — Raw JSON service account, pasted directly as the secret value.

4. All `NEXT_PUBLIC_*` variables listed above (needed at build time).

5. Required server-side secrets: `GOOGLE_MAPS_API_KEY`, `OPENWEATHERMAP_API_KEY` (plus `VERTEX_API_KEY` only if you use API-key auth for Vertex AI).

### How the workflow works

1. Checks out the `production` branch
2. Installs dependencies with `npm ci`
3. Normalizes and writes the service account JSON to `$HOME/firebase-service-account.json` from base64 or raw JSON secret input
4. Validates the JSON is valid and contains `project_id`
5. Sets `GOOGLE_APPLICATION_CREDENTIALS` for the build and deploy steps
6. Runs `npm run build` with all environment variables
7. Deploys with `firebase deploy --only apphosting`

### Troubleshooting CI failures

| Error | Cause | Fix |
|---|---|---|
| `Service account JSON is invalid` | The service account secret is empty, corrupted, or not valid JSON/base64 | Re-create the secret: `base64 < key.json | tr -d '\n'` and paste into `FIREBASE_SERVICE_ACCOUNT_B64` (or `FIREBASE_SERVICE_ACCOUNT_BASE64`) |
| `Method doesn't allow unregistered callers` | Deploy call reached GCP without an authenticated principal (invalid/malformed credentials) | Recreate the deploy key as a **service account JSON key**, store it in `FIREBASE_SERVICE_ACCOUNT_B64`, and ensure the workflow validates `type=service_account`, `client_email`, and `private_key` |
| `Failed to authenticate, have you run firebase login?` | `GOOGLE_APPLICATION_CREDENTIALS` isn't pointing to a valid service account, or the account lacks permissions | Ensure the service account has **Firebase Admin**, **App Hosting Admin**, and **Cloud Run Admin** roles |
| `setIamPolicy had HTTP Error: 403, Policy update access denied` | The deploy principal cannot update project IAM policy | Grant **Project IAM Admin** (`roles/resourcemanager.projectIamAdmin`) or a custom role with `resourcemanager.projects.setIamPolicy` for the deploy principal |
| `Failed to build your app` (Cloud Build failure) | Cloud Build can't resolve Secret Manager secrets, or the build script fails | (1) Create all secrets listed in `apphosting.yaml` in Secret Manager. (2) Grant App Hosting SA the Secret Manager Secret Accessor role. (3) Enable the Secret Manager API on the project. |
| `Missing required environment variables` | Build-time env vars not set | Add missing vars as GitHub Secrets |

#### Fixing `setIamPolicy` 403 on project `your-firebase-project-id`

1. Identify the deploy principal (the `client_email` from your service account JSON).
2. Grant IAM policy update permission:
   ```bash
   gcloud projects add-iam-policy-binding your-firebase-project-id \
     --member="serviceAccount:DEPLOY_SA_EMAIL" \
     --role="roles/resourcemanager.projectIamAdmin"
   ```
3. Confirm the binding exists:
   ```bash
   gcloud projects get-iam-policy your-firebase-project-id \
     --flatten="bindings[].members" \
     --filter="bindings.members:DEPLOY_SA_EMAIL AND bindings.role:roles/resourcemanager.projectIamAdmin" \
     --format="table(bindings.role,bindings.members)"
   ```
4. Re-run the GitHub Actions deploy workflow.

#### Fixing App Hosting queue `409 unable to queue the operation`

- Cause: another App Hosting rollout/build is already active for backend `studio`.
- CI behavior: `.github/workflows/app-hosting-release.yml` retries `firebase deploy --only apphosting` up to 8 times with 60s delay.
- Manual fix if retries are exhausted:
   1. Open Firebase Console App Hosting rollout page and wait for active rollout/build completion.
   2. Re-run the failed GitHub Actions workflow.

#### Fixing Developer Connect `403 developerconnect.gitRepositoryLinks.get`

- Cause: deploy principal cannot read the linked repository metadata in Developer Connect.
- Required permission: `developerconnect.gitRepositoryLinks.get` on the configured connection/link.
- Grant a Developer Connect read/viewer role to the deploy service account on:
   - connection: `projects/your-firebase-project-id/locations/us-central1/connections/apphosting-github-conn-im5blxa`
   - repository link: `nasakib-studio`
- Re-run deployment after the IAM binding propagates.

## Firebase App Hosting (apphosting.yaml)

The `apphosting.yaml` file defines runtime config for the App Hosting backend on Cloud Run:

- Public `NEXT_PUBLIC_*` Firebase vars are set as plaintext `value:` entries (safe to commit)
- Secrets like `GOOGLE_MAPS_API_KEY` and `OPENWEATHERMAP_API_KEY` use `secret:` references to Google Secret Manager
- Secrets are **RUNTIME-only by default** and are not resolved during Cloud Build, which prevents build failures when secrets are not yet provisioned.
- Exception: `NEXT_PUBLIC_MESSAGE_CONTENT_ENCRYPTION_KEY` is available at `BUILD` and `RUNTIME` because it must be embedded by Next.js at build time.

### Required Secret Manager secrets

Before deploying, create these secrets in [Google Secret Manager](https://console.cloud.google.com/security/secret-manager) for project `your-firebase-project-id`:

| Secret name | Description |
|---|---|
| `NEXT_PUBLIC_GOOGLE_MAPS_API_KEY` | Browser-restricted Google Maps API key |
| `GOOGLE_MAPS_API_KEY` | Server-restricted Google Maps API key |
| `NEXT_PUBLIC_GOOGLE_API_KEY` | Browser-restricted Google API key |
| `OPENWEATHERMAP_API_KEY` | OpenWeatherMap API key |

The App Hosting service account also needs the **Secret Manager Secret Accessor** role (`roles/secretmanager.secretAccessor`) on these secrets.

`TICKETMASTER_API_KEY`, `TICKETMASTER_SECRET_KEY`, and `STRIPE_SECRET_KEY` are treated as optional integrations and are not referenced in `apphosting.yaml` to avoid blocking rollouts in environments where those secrets are not provisioned.

`GEMINI_API_KEY` is also optional and is not referenced in `apphosting.yaml`; when omitted, AI features are unavailable but deployment still succeeds.

`VERTEX_API_KEY` is optional. Only add it if you explicitly use Vertex AI API-key authentication. If omitted, Vertex AI uses application default credentials from the backend runtime service account.

`FIREBASE_SERVICE_ACCOUNT` and `FIREBASE_SERVICE_ACCOUNT_BASE64` are intentionally **not** referenced in `apphosting.yaml`; on Firebase App Hosting, Firebase Admin should use application default credentials from the runtime service account.

To add a new secret:
1. Create it in [Google Secret Manager](https://console.cloud.google.com/security/secret-manager)
2. Reference it in `apphosting.yaml`:
   ```yaml
   - variable: MY_SECRET
     secret: projects/PROJECT_ID/secrets/MY_SECRET/versions/latest
     availability:
       - RUNTIME
   ```

## Manual CLI Deploy

```bash
# 1. Authenticate
firebase login

# 2. Build
npm ci && npm run build

# 3. Deploy
firebase deploy --only apphosting --project your-firebase-project-id
```

## Docker

The included `Dockerfile` builds a production-ready container:

```bash
docker build -t spotlight-local .
docker run -p 8080:8080 spotlight-local
```

The Dockerfile uses a multi-stage build: install deps → build Next.js → copy only production artifacts to the final image.
