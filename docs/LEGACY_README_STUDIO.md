# Spotlight Local – Firebase Studio Starter

Spotlight Local is a Firebase Studio starter that pairs a Next.js front end with Google Maps, OpenWeatherMap, and Genkit AI to surface a single “best spot” near the user. The platform features an **immersive, weather-aware UI** that reflects the user's real-time atmospheric conditions, combined with a **high-contrast, accessibility-first design system** for maximum clarity on any background.

## Ecosystem Connectome Integration
Spotlight Local serves as the primary "Digital Nervous System" for Vector Core Holdings. All localized microtransactions, tips, and boosts are passed through the `ConnectomeService` as strict, anonymized vectors. This data is piped via GCP Pub/Sub to `babelForge` for topological math processing. PII is strictly scrubbed at the edge.

## Documentation by Audience

- **Humans**: `docs/DEVELOPMENT.md`
- **AI agents**: `docs/AI_CONTEXT.md`

## Getting Started

To get the application running, you must configure your environment variables and enable the necessary Google Cloud services. The application will not function correctly without these steps.

### 1. Environment Variable Setup (`.env.local`)

Create `.env.local` in the project root. The app reads this file automatically during `npm run dev`.

**a. Firebase Web App Keys (Client-Side)**
- In the Firebase Console, go to **Project settings** > **General**.
- Under "Your apps", select your web app and find the **Config** for the Firebase SDK snippet.
- Copy the configuration values into your `.env` file:
    ```env
    # Firebase Web App Configuration
    NEXT_PUBLIC_FIREBASE_API_KEY="YOUR_API_KEY"
    NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN="YOUR_AUTH_DOMAIN"
    NEXT_PUBLIC_FIREBASE_PROJECT_ID="YOUR_PROJECT_ID"
    NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET="YOUR_STORAGE_BUCKET"
    NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID="YOUR_MESSAGING_SENDER_ID"
    NEXT_PUBLIC_FIREBASE_APP_ID="YOUR_APP_ID"
    NEXT_PUBLIC_FIREBASE_MEASUREMENT_ID="YOUR_MEASUREMENT_ID"
    ```

**b. Google Maps API Keys**
- You need two keys: one server-side key for secure API requests and one browser key for photo URLs and other client-visible calls. **Both values must also be configured in your production hosting provider’s environment dashboard.**
- In the Google Cloud Console, create a **server key** that is restricted to the `Places API` and `Geocoding API` and locked down to your hosting environment (IP address restrictions are recommended). Add it to your `.env` file:
    ```env
    # Google Maps API Key for server-side usage
    GOOGLE_MAPS_API_KEY="YOUR_SERVER_GOOGLE_MAPS_API_KEY"
    ```
- Create a separate **browser key** with HTTP referrer restrictions for your local dev origin (`http://localhost:3000`) and any deployed domains. Add it (and the matching `NEXT_PUBLIC_GOOGLE_MAPS_API_KEY`, which some components reference) to your `.env` file:
    ```env
    # Google Maps API Key for client-side usage (photo URLs, etc.)
    NEXT_PUBLIC_GOOGLE_MAPS_API_KEY="YOUR_BROWSER_GOOGLE_MAPS_API_KEY"
    NEXT_PUBLIC_GOOGLE_API_KEY="YOUR_BROWSER_GOOGLE_MAPS_API_KEY"
    ```

**c. OpenWeatherMap API Key (for weather & themes)**
- Required for weather-driven backgrounds and `/api/ip-location` to auto-detect approximate coordinates.
- Add the key to `.env.local`:
    ```env
    OPENWEATHERMAP_API_KEY="YOUR_OPENWEATHERMAP_KEY"
    ```
- After adding the key, run:
    ```bash
    npm run check-weather -- "Atlanta, GA"
    ```
  The script validates the key and reports API errors up front.
    
**d. Vertex AI API Key (Alternative for Local Development)**
- As an alternative to a service account file for local development, you can use a Vertex AI API key with Express Mode.
- In the Google Cloud Console, create a Vertex AI API key.
- Add the key to your `.env.local` file:
    ```env
    VERTEX_API_KEY="YOUR_VERTEX_AI_API_KEY"
    ```

**e. Firebase Service Account Key (Server-Side for AI & Admin)**
- This is required for all server-side AI (Genkit) and Firestore Admin operations if you are not using a Vertex AI API Key.
- In the Firebase Console, go to **Project settings** > **Service accounts**.
- Click **Generate new private key**, then confirm to download the JSON file.
- Choose **one** of the following ways to provide the credentials:
    1. **File path (local development):** Rename the file to `service-account-file.json`, place it in the project root, and add to your `.env`:
        ```env
        GOOGLE_APPLICATION_CREDENTIALS="./service-account-file.json"
        ```
    2. **Inline JSON (hosting providers that cannot mount files):** Copy the JSON object onto a single line and add:
        ```env
        FIREBASE_SERVICE_ACCOUNT='{"type":"service_account","project_id":"YOUR_PROJECT_ID",...}'
        ```
    3. **Base64-encoded JSON (CI/CD friendly):** Encode the JSON file using `base64` and add:
        ```env
        FIREBASE_SERVICE_ACCOUNT_BASE64="BASE64_ENCODED_SERVICE_ACCOUNT_JSON"
        ```
- The app will automatically detect which format you used when it initializes the Firebase Admin SDK.

After editing `.env.local`, restart `npm run dev` so Next.js picks up the new values.  
You can verify everything is wired up by running:
```bash
node scripts/dump-env.mjs
```
This script prints the critical environment variables (with sensitive values masked) so you can confirm `GOOGLE_APPLICATION_CREDENTIALS`, Firebase, Google Maps, and OpenWeatherMap keys are loading properly.

### AI review summarization requirements

The place-review summaries (Gemini) run on Vertex AI. Make sure all of the following are true for your Firebase/GCP project:

1. Billing plan is **Blaze** (pay-as-you-go) and Vertex AI is enabled.
2. The service account referenced in `.env.local` (either via `GOOGLE_APPLICATION_CREDENTIALS`, `FIREBASE_SERVICE_ACCOUNT`, or the base64 variant) has at least the **Vertex AI User** role, which grants the `aiplatform.endpoints.predict` permission.
3. Restart the dev server after adjusting credentials or IAM roles so Genkit picks up the refreshed permissions.

If summaries still fall back to “Review summarization is currently unavailable”, check the dev server console for `[AI] Failed to summarize reviews…` logs—403 errors indicate the service account is missing the role or Vertex AI isn’t enabled yet.

### Fixing “AI features aren’t configured correctly” (AI Concierge)

If AI Concierge shows a configuration error, do this in order:

Replace `<your-project-id>` below with your project ID from **Firebase Console → Project settings → General → Project ID**.

1. **Enable Vertex AI API**
   - Open: https://console.cloud.google.com/apis/library/aiplatform.googleapis.com?project=<your-project-id> (replace `<your-project-id>` with your actual project ID)
   - Click **Enable** (or **Manage** if already enabled).

2. **Grant Vertex AI access to your runtime identity**
   - Open IAM: https://console.cloud.google.com/iam-admin/iam?project=<your-project-id> (replace `<your-project-id>` with your actual project ID)
   - Click **Grant access**.
   - In **New principals**, enter the service account your app runs as:
     - Local dev (key file): the `client_email` in your JSON key.
     - Firebase App Hosting/Cloud Run: the runtime service account shown in Cloud Run service details.
   - In **Select a role**, pick **Vertex AI User**.
   - Click **Save**.

3. **Set one AI credential locally** (choose one)
   - `GEMINI_API_KEY`, or
   - `VERTEX_API_KEY`, or
   - `GOOGLE_APPLICATION_CREDENTIALS` (or `FIREBASE_SERVICE_ACCOUNT` / `FIREBASE_SERVICE_ACCOUNT_BASE64`).

4. **Verify env values are loaded**
   - Run: `node scripts/dump-env.mjs`
   - Confirm at least one of `GEMINI_API_KEY`, `VERTEX_API_KEY`, `GOOGLE_APPLICATION_CREDENTIALS`, `FIREBASE_SERVICE_ACCOUNT`, or `FIREBASE_SERVICE_ACCOUNT_BASE64` is set.

5. **Restart and retest**
   - Restart `npm run dev`.
   - Sign in and retry **AI Concierge**.

### Production deploy checklist

When deploying via Firebase App Hosting (CLI or GitHub Actions), define the same environment variables configured in `.env.local`:

- Client-facing keys (`NEXT_PUBLIC_*`) must be present at **build time** so Next.js can inline them.
- Server-only secrets such as `GOOGLE_MAPS_API_KEY`, `OPENWEATHERMAP_API_KEY`, and `GOOGLE_APPLICATION_CREDENTIALS`/`FIREBASE_SERVICE_ACCOUNT` must be set wherever the build runs (App Hosting build step, GitHub Actions, etc.).

After setting the values, redeploy so the platform rebuilds with the new configuration. Running `node scripts/dump-env.mjs` locally is a quick way to spot missing variables before pushing.

### App Hosting Deployments

Spotlight Local isn’t a static app; it renders server-side logic and AI calls from Firebase **App Hosting** (which runs the Next.js server in `us-central1`). Both manual and automated deploys build the same Docker image described in the repo’s root `Dockerfile`.

**Manual deploys (`firebase deploy --only apphosting`):**
1. Build locally with the same env vars you use in production (`npm ci && npm run build` with `.env.production` loaded).
2. Run `firebase deploy --only apphosting` to publish the latest bundle. App Hosting builds the container (or uses the provided Dockerfile), pushes it to the managed Cloud Run service, and updates your custom domain automatically.
3. For preview channels, use `firebase apphosting:channel:deploy <channel-name>` and share the generated URL.

**GitHub Actions CI/CD (App Hosting):**
- `.github/workflows/app-hosting-release.yml` runs on every push to `production`, executes `npm ci && npm run build`, and then calls `firebase deploy --only apphosting --non-interactive`.
- Provide the same env vars defined in `.env.local` as GitHub secrets (everything `NEXT_PUBLIC_*`, `GOOGLE_MAPS_API_KEY`, `OPENWEATHERMAP_API_KEY`, etc.).
- Service account authentication:
  - Option A: store the raw JSON in `FIREBASE_SERVICE_ACCOUNT`.
  - Option B (recommended): base64‑encode the JSON (`base64 < key.json | tr -d '\n'`) and store it in `FIREBASE_SERVICE_ACCOUNT_B64`. The workflow decodes whichever secret exists into `$HOME/firebase-service-account.json`, points `GOOGLE_APPLICATION_CREDENTIALS` at it, and sets `FIREBASE_CLI_LOGIN=service-account`.
- Monitor deploy logs from the **Actions** tab—failed builds or deploys will block the release until fixed.

Because we rely on App Hosting now, Firebase Hosting is fully disabled; only the App Hosting pipelines (CLI or GitHub Actions) will ship builds, and Firebase’s “global build” uses the included Dockerfile with Cloud Logging only outputs.

### 2. Required API Services

For the application to function, you must enable the following APIs in your Google Cloud project (`your-firebase-project-id`):
- **Places API**: For searching and fetching details about establishments.
- **Geocoding API**: For converting addresses into geographic coordinates.
- **Vertex AI API**: For all generative AI features.
- **Cloud SQL Admin API**: For Data Connect to manage its database.

You can enable them by visiting the [Google Cloud API Library](https://console.cloud.google.com/apis/library?project=your-firebase-project-id).

### 3. OAuth Configuration for Google Sign-In

To allow users to sign in with Google, you must authorize your application's URLs.
1.  **Go to the Credentials Page**: Navigate to the [Credentials page](https://console.cloud.google.com/apis/credentials?project=your-firebase-project-id) in the Google Cloud Console.
2.  **Select Your Web Client ID**: Under "OAuth 2.0 Client IDs", click on the name of the Web Client ID you are using.
3.  **Add Authorized JavaScript origins**:
    *   On the client ID details page, find the **"Authorized JavaScript origins"** section.
    *   Click **+ ADD URI** and add the following URLs one by one:
        *   `https://spotlight-local.info`
        *   `https://9000-firebase-studio-1753931399909.cluster-hf4yr35cmnbd4vhbxvfvc6cp5q.cloudworkstations.dev`
        *   `https://6000-firebase-studio-1753931399909.cluster-hf4yr35cmnbd4vhbxvfvc6cp5q.cloudworkstations.dev`
        *   `https://studio--your-firebase-project-id.us-central1.hosted.app`
4.  **Add Authorized redirect URIs**:
    *   Still on the OAuth client details page, locate **"Authorized redirect URIs"**.
    *   Add the Firebase handlers:
        *   `https://your-firebase-project-id.firebaseapp.com/__/auth/handler`
        *   `https://spotlight-local.info/__/auth/handler`
5.  **Save Changes**. It may take a few minutes for the changes to propagate.

> **Popup vs redirect:** The app starts Google auth using `signInWithPopup`, but automatically falls back to `signInWithRedirect` when it detects blocked/closed popups. Ensure both flows are permitted by your OAuth configuration above.

### 4. Development Tips

- **Async UI contract:** Every user-triggered async call must follow the flow in `docs/expected-flow.md` (loading flag, disabled triggers, `try/catch/finally`, user-facing toast). See planner, result-card save, plan-chat, and landing page for reference implementations.
- **Guest UX:** Anonymous sessions can:
  - Fetch community recommendations (rules allow `get/list` on `/recommendations`).
  - See AI “Spotlight pick” explanations even before signing in (Gemini runs with an empty saved-spots profile when `userId` is missing).
  - Use “use my location,” which first attempts precise geolocation and then falls back to `/api/ip-location` (multi-provider IP geo) if access is denied anywhere in the world.
  - See a global banner reminding them when an action requires an account (saving, sharing, joining chats) plus a CTA to sign in.
- **Weather verification:** Always run `npm run check-weather` after cloning or changing keys to avoid the “OPENWEATHERMAP_API_KEY missing” console spam and to keep the weather background in sync with the docs.
- **CSP & analytics:** If you adjust Google Analytics/Tag Manager, also update the CSP in `next.config.js` (`img-src`, `script-src`, etc.) to keep the browser console clean.

## Project Structure

The runtime code mirrors the product blueprint (`docs/blueprint.md`) and async contract (`docs/expected-flow.md`). Routes stay thin inside `src/app`, while each user-facing capability lives in `src/features/<name>` alongside its hooks, components, and server actions. Cross-cutting building blocks sit under `src/shared`.

```
src/
  app/                          # Next.js App Router routes and layouts (thin wrappers)
    page.tsx                    # Landing / home
    search/                     # Place search + AI "Spotlight pick"
    saved/                      # Saved spots list
    planner/                    # AI daily planner
    plan/[planId]/              # Public plan detail + join flow
    events/                     # AI event recommendations
    feed/                       # Social feed (posts, upvotes/downvotes, reposts)
    communities/                # Local communities browser
    messages/                   # Direct messages + group threads
    ai-concierge/               # AI-powered interest recommendations
    profile/                    # AI-generated user profile & activity
    conditional-planner/        # Conditional "if-this-then-that" AI planner
    group-planner/              # Collaborative group plan builder
    deals/                      # AI-curated local deals
    business/
      dashboard/                # Business owner dashboard + profile
      analytics/                # Business analytics
      offerings/                # Manage promotions / offerings
    for-businesses/             # Marketing landing for business owners
    signin/                     # Google Sign-In page
    signup/                     # Account creation page
    privacy/                    # Privacy policy
    api/                        # Next.js API routes (ip-location, events, etc.)
  features/
    spotlight/                  # Landing/hero experience + weather handoff
    search/                     # Search form + hook + server action
    saved-spots/                # Saved list UI + Firestore interactions
    planner/                    # Daily planner client + server actions
    events/                     # Event recommendations client + API action
  shared/
    providers/
      firebase/                 # Firebase contexts, hooks, and client bootstrap
      weather.tsx               # Weather/time-of-day context
      actor-context.tsx         # Active actor (user/business) context
    services/
      firestore.ts              # Client Firestore helpers (saveSpot, etc.)
    hooks/                      # Cross-feature hooks (use-toast, use-mobile, use-async-flow)
    utils/                      # `cn`, sanitize helpers, etc.
    npm run check-weather -- "Atlanta, GA"
    ```
  The script validates the key and reports API errors up front.
    
**d. Vertex AI API Key (Alternative for Local Development)**
- As an alternative to a service account file for local development, you can use a Vertex AI API key with Express Mode.
- In the Google Cloud Console, create a Vertex AI API key.
- Add the key to your `.env.local` file:
    ```env
    VERTEX_API_KEY="YOUR_VERTEX_AI_API_KEY"
    ```

**e. Firebase Service Account Key (Server-Side for AI & Admin)**
- This is required for all server-side AI (Genkit) and Firestore Admin operations if you are not using a Vertex AI API Key.
- In the Firebase Console, go to **Project settings** > **Service accounts**.
- Click **Generate new private key**, then confirm to download the JSON file.
- Choose **one** of the following ways to provide the credentials:
    1. **File path (local development):** Rename the file to `service-account-file.json`, place it in the project root, and add to your `.env`:
        ```env
        GOOGLE_APPLICATION_CREDENTIALS="./service-account-file.json"
        ```
    2. **Inline JSON (hosting providers that cannot mount files):** Copy the JSON object onto a single line and add:
        ```env
        FIREBASE_SERVICE_ACCOUNT='{"type":"service_account","project_id":"YOUR_PROJECT_ID",...}'
        ```
    3. **Base64-encoded JSON (CI/CD friendly):** Encode the JSON file using `base64` and add:
        ```env
        FIREBASE_SERVICE_ACCOUNT_BASE64="BASE64_ENCODED_SERVICE_ACCOUNT_JSON"
        ```
- The app will automatically detect which format you used when it initializes the Firebase Admin SDK.

After editing `.env.local`, restart `npm run dev` so Next.js picks up the new values.  
You can verify everything is wired up by running:
```bash
node scripts/dump-env.mjs
```
This script prints the critical environment variables (with sensitive values masked) so you can confirm `GOOGLE_APPLICATION_CREDENTIALS`, Firebase, Google Maps, and OpenWeatherMap keys are loading properly.

### AI review summarization requirements

The place-review summaries (Gemini) run on Vertex AI. Make sure all of the following are true for your Firebase/GCP project:

1. Billing plan is **Blaze** (pay-as-you-go) and Vertex AI is enabled.
2. The service account referenced in `.env.local` (either via `GOOGLE_APPLICATION_CREDENTIALS`, `FIREBASE_SERVICE_ACCOUNT`, or the base64 variant) has at least the **Vertex AI User** role, which grants the `aiplatform.endpoints.predict` permission.
3. Restart the dev server after adjusting credentials or IAM roles so Genkit picks up the refreshed permissions.

If summaries still fall back to “Review summarization is currently unavailable”, check the dev server console for `[AI] Failed to summarize reviews…` logs—403 errors indicate the service account is missing the role or Vertex AI isn’t enabled yet.

### Fixing “AI features aren’t configured correctly” (AI Concierge)

If AI Concierge shows a configuration error, do this in order:

Replace `<your-project-id>` below with your project ID from **Firebase Console → Project settings → General → Project ID**.

1. **Enable Vertex AI API**
   - Open: https://console.cloud.google.com/apis/library/aiplatform.googleapis.com?project=<your-project-id> (replace `<your-project-id>` with your actual project ID)
   - Click **Enable** (or **Manage** if already enabled).

2. **Grant Vertex AI access to your runtime identity**
   - Open IAM: https://console.cloud.google.com/iam-admin/iam?project=<your-project-id> (replace `<your-project-id>` with your actual project ID)
   - Click **Grant access**.
   - In **New principals**, enter the service account your app runs as:
     - Local dev (key file): the `client_email` in your JSON key.
     - Firebase App Hosting/Cloud Run: the runtime service account shown in Cloud Run service details.
   - In **Select a role**, pick **Vertex AI User**.
   - Click **Save**.

3. **Set one AI credential locally** (choose one)
   - `GEMINI_API_KEY`, or
   - `VERTEX_API_KEY`, or
   - `GOOGLE_APPLICATION_CREDENTIALS` (or `FIREBASE_SERVICE_ACCOUNT` / `FIREBASE_SERVICE_ACCOUNT_BASE64`).

4. **Verify env values are loaded**
   - Run: `node scripts/dump-env.mjs`
   - Confirm at least one of `GEMINI_API_KEY`, `VERTEX_API_KEY`, `GOOGLE_APPLICATION_CREDENTIALS`, `FIREBASE_SERVICE_ACCOUNT`, or `FIREBASE_SERVICE_ACCOUNT_BASE64` is set.

5. **Restart and retest**
   - Restart `npm run dev`.
   - Sign in and retry **AI Concierge**.

### Production deploy checklist

When deploying via Firebase App Hosting (CLI or GitHub Actions), define the same environment variables configured in `.env.local`:

- Client-facing keys (`NEXT_PUBLIC_*`) must be present at **build time** so Next.js can inline them.
- Server-only secrets such as `GOOGLE_MAPS_API_KEY`, `OPENWEATHERMAP_API_KEY`, and `GOOGLE_APPLICATION_CREDENTIALS`/`FIREBASE_SERVICE_ACCOUNT` must be set wherever the build runs (App Hosting build step, GitHub Actions, etc.).

After setting the values, redeploy so the platform rebuilds with the new configuration. Running `node scripts/dump-env.mjs` locally is a quick way to spot missing variables before pushing.

### App Hosting Deployments

Spotlight Local isn’t a static app; it renders server-side logic and AI calls from Firebase **App Hosting** (which runs the Next.js server in `us-central1`). Both manual and automated deploys build the same Docker image described in the repo’s root `Dockerfile`.

**Manual deploys (`firebase deploy --only apphosting`):**
1. Build locally with the same env vars you use in production (`npm ci && npm run build` with `.env.production` loaded).
2. Run `firebase deploy --only apphosting` to publish the latest bundle. App Hosting builds the container (or uses the provided Dockerfile), pushes it to the managed Cloud Run service, and updates your custom domain automatically.
3. For preview channels, use `firebase apphosting:channel:deploy <channel-name>` and share the generated URL.

**GitHub Actions CI/CD (App Hosting):**
- `.github/workflows/app-hosting-release.yml` runs on every push to `production`, executes `npm ci && npm run build`, and then calls `firebase deploy --only apphosting --non-interactive`.
- Provide the same env vars defined in `.env.local` as GitHub secrets (everything `NEXT_PUBLIC_*`, `GOOGLE_MAPS_API_KEY`, `OPENWEATHERMAP_API_KEY`, etc.).
- Service account authentication:
  - Option A: store the raw JSON in `FIREBASE_SERVICE_ACCOUNT`.
  - Option B (recommended): base64‑encode the JSON (`base64 < key.json | tr -d '\n'`) and store it in `FIREBASE_SERVICE_ACCOUNT_B64`. The workflow decodes whichever secret exists into `$HOME/firebase-service-account.json`, points `GOOGLE_APPLICATION_CREDENTIALS` at it, and sets `FIREBASE_CLI_LOGIN=service-account`.
- Monitor deploy logs from the **Actions** tab—failed builds or deploys will block the release until fixed.

Because we rely on App Hosting now, Firebase Hosting is fully disabled; only the App Hosting pipelines (CLI or GitHub Actions) will ship builds, and Firebase’s “global build” uses the included Dockerfile with Cloud Logging only outputs.

### 2. Required API Services

For the application to function, you must enable the following APIs in your Google Cloud project (`your-firebase-project-id`):
- **Places API**: For searching and fetching details about establishments.
- **Geocoding API**: For converting addresses into geographic coordinates.
- **Vertex AI API**: For all generative AI features.
- **Cloud SQL Admin API**: For Data Connect to manage its database.

You can enable them by visiting the [Google Cloud API Library](https://console.cloud.google.com/apis/library?project=your-firebase-project-id).

### 3. OAuth Configuration for Google Sign-In

To allow users to sign in with Google, you must authorize your application's URLs.
1.  **Go to the Credentials Page**: Navigate to the [Credentials page](https://console.cloud.google.com/apis/credentials?project=your-firebase-project-id) in the Google Cloud Console.
2.  **Select Your Web Client ID**: Under "OAuth 2.0 Client IDs", click on the name of the Web Client ID you are using.
3.  **Add Authorized JavaScript origins**:
    *   On the client ID details page, find the **"Authorized JavaScript origins"** section.
    *   Click **+ ADD URI** and add the following URLs one by one:
        *   `https://spotlight-local.info`
        *   `https://9000-firebase-studio-1753931399909.cluster-hf4yr35cmnbd4vhbxvfvc6cp5q.cloudworkstations.dev`
        *   `https://6000-firebase-studio-1753931399909.cluster-hf4yr35cmnbd4vhbxvfvc6cp5q.cloudworkstations.dev`
        *   `https://studio--your-firebase-project-id.us-central1.hosted.app`
4.  **Add Authorized redirect URIs**:
    *   Still on the OAuth client details page, locate **"Authorized redirect URIs"**.
    *   Add the Firebase handlers:
        *   `https://your-firebase-project-id.firebaseapp.com/__/auth/handler`
        *   `https://spotlight-local.info/__/auth/handler`
5.  **Save Changes**. It may take a few minutes for the changes to propagate.

> **Popup vs redirect:** The app starts Google auth using `signInWithPopup`, but automatically falls back to `signInWithRedirect` when it detects blocked/closed popups. Ensure both flows are permitted by your OAuth configuration above.

### 4. Development Tips

- **Async UI contract:** Every user-triggered async call must follow the flow in `docs/expected-flow.md` (loading flag, disabled triggers, `try/catch/finally`, user-facing toast). See planner, result-card save, plan-chat, and landing page for reference implementations.
- **Guest UX:** Anonymous sessions can:
  - Fetch community recommendations (rules allow `get/list` on `/recommendations`).
  - See AI “Spotlight pick” explanations even before signing in (Gemini runs with an empty saved-spots profile when `userId` is missing).
  - Use “use my location,” which first attempts precise geolocation and then falls back to `/api/ip-location` (multi-provider IP geo) if access is denied anywhere in the world.
  - See a global banner reminding them when an action requires an account (saving, sharing, joining chats) plus a CTA to sign in.
- **Weather verification:** Always run `npm run check-weather` after cloning or changing keys to avoid the “OPENWEATHERMAP_API_KEY missing” console spam and to keep the weather background in sync with the docs.
- **CSP & analytics:** If you adjust Google Analytics/Tag Manager, also update the CSP in `next.config.js` (`img-src`, `script-src`, etc.) to keep the browser console clean.

## Project Structure

The runtime code mirrors the product blueprint (`docs/blueprint.md`) and async contract (`docs/expected-flow.md`). Routes stay thin inside `src/app`, while each user-facing capability lives in `src/features/<name>` alongside its hooks, components, and server actions. Cross-cutting building blocks sit under `src/shared`.

```
src/
  app/                          # Next.js App Router routes and layouts (thin wrappers)
    page.tsx                    # Landing / home
    search/                     # Place search + AI "Spotlight pick"
    saved/                      # Saved spots list
    planner/                    # AI daily planner
    plan/[planId]/              # Public plan detail + join flow
    events/                     # AI event recommendations
    feed/                       # Social feed (posts, upvotes/downvotes, reposts)
    communities/                # Local communities browser
    messages/                   # Direct messages + group threads
    ai-concierge/               # AI-powered interest recommendations
    profile/                    # AI-generated user profile & activity
    conditional-planner/        # Conditional "if-this-then-that" AI planner
    group-planner/              # Collaborative group plan builder
    deals/                      # AI-curated local deals
    business/
      dashboard/                # Business owner dashboard + profile
      analytics/                # Business analytics
      offerings/                # Manage promotions / offerings
    for-businesses/             # Marketing landing for business owners
    signin/                     # Google Sign-In page
    signup/                     # Account creation page
    privacy/                    # Privacy policy
    api/                        # Next.js API routes (ip-location, events, etc.)
  features/
    spotlight/                  # Landing/hero experience + weather handoff
    search/                     # Search form + hook + server action
    saved-spots/                # Saved list UI + Firestore interactions
    planner/                    # Daily planner client + server actions
    events/                     # Event recommendations client + API action
  shared/
    providers/
      firebase/                 # Firebase contexts, hooks, and client bootstrap
      weather.tsx               # Weather/time-of-day context
      actor-context.tsx         # Active actor (user/business) context
    services/
      firestore.ts              # Client Firestore helpers (saveSpot, etc.)
    hooks/                      # Cross-feature hooks (use-toast, use-mobile, use-async-flow)
    utils/                      # `cn`, sanitize helpers, etc.
  services/
    server/
      social.ts                 # Social features server layer (Firestore Admin SDK)
      firestore.ts              # Server-side Firestore admin helpers
      places.ts                 # Server-side Google Maps places search
```

See `docs/architecture-refactor.md` for the migration plan and reasoning, plus how to add additional features to this layout.

---

### IMPORTANT: Security Note
To keep your credentials secure, your `.env` file and `service-account-file.json` are already listed in `.gitignore` and should **never** be committed to version control.

## Monetization & Smart Contracts (Web3)

Spotlight Local uses an integrated Web3 microtransaction framework deployed on Base Sepolia and Solana Devnet to support local commerce and creator economies.
- **FeeRouter.sol**: All peer-to-peer tip transfers are routed through this smart contract, which transparently deducts a configurable platform fee (default 2%) and transfers it to the platform Treasury.
- **GeohashEscrow.sol**: A localized smart contract marketplace where businesses lock up funds for micro-gigs. A 3% business-tier fee is deducted upfront on creation.
- **Premium Boosts**: Users can optionally pay a 100%-platform-fee micropayment ($0.99) to elevate their ephemeral shoutout. Boosted shoutouts jump to the top of geospatial feeds and receive extended Time-to-Live (TTL) protections across Next.js and React Native.

## Local Development & Testing

### Postman Test Suites
We use Postman Collections (`postman/Studio_Collection.json`) for testing core services like Babel Forge and Spotlight Local. 
To run these tests locally:
1. Ensure you have Newman installed: `npm install -g newman`
2. Run the collection against the Dev environment:
   ```bash
   newman run postman/Studio_Collection.json -e postman/Dev_Environment.json --env-var "authToken=YOUR_DEV_TOKEN"
   ```
These tests are also integrated into the CI pipeline (`.github/workflows/postman.yml`) and will automatically gate any pull requests that break core functionality.
