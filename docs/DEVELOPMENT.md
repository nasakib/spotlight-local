# Development Guide

Audience: humans contributing to Spotlight Local.
AI agents should use `docs/AI_CONTEXT.md`.

## Quick Start

```bash
# 1. Install dependencies
npm ci

# 2. Copy environment template and fill in your values
cp .env.example .env.local
# Edit .env.local with your real credentials

# 3. Start the dev server
npm run dev
# → http://localhost:3000
```

## Contributor Workflow (Humans)

1. Create a branch from `production`.
2. Make focused changes for a single task.
3. Validate before opening a PR:
   - `npm run lint`
   - `npm run build`
   - `npx vitest run`
4. Open a PR targeting `production`.

## Scripts

| Command | Description |
|---|---|
| `npm run dev` | Start Next.js dev server on port 3000 |
| `npm run build` | Production build (runs `check-env` first) |
| `npm run start` | Start production server |
| `npm run lint` | Run ESLint |
| `npm test` | Run Vitest in watch mode |
| `npx vitest run` | Run tests once |
| `npm run check-weather` | Validate OpenWeatherMap API key |
| `npm run check-env` | Verify all required env vars are set |
| `npm audit` | Check for known dependency vulnerabilities |
| `npm audit fix` | Apply safe (non-breaking) vulnerability fixes |

## Project Structure

```
src/
  app/                          # Next.js App Router routes and layouts (thin wrappers)
    page.tsx                    # Landing / home
    search/                     # Place search + AI "Spotlight pick"
    saved/                      # Saved spots list
    planner/                    # AI daily planner
    plan/[planId]/              # Public plan detail + join flow
    events/                     # AI event recommendations
    pulse/                       # Social pulse (posts, likes, reposts)
    tribes/                # Local tribes browser
    messages/                   # Direct messages + group threads
    users/                      # User discovery — search, follow, DM
    ai-concierge/               # AI-powered interest recommendations
    profile/                    # AI-generated user profile & activity
    conditional-planner/        # Conditional "if-this-then-that" AI planner
    group-planner/              # Collaborative group plan builder
    deals/                      # AI-curated local deals
    business/                   # Business portal (dashboard, analytics, offerings)
    for-businesses/             # Marketing landing for business owners
    signin/ signup/             # Auth pages
    api/                        # API routes (ip-location, events/recommendations, etc.)
  features/                # Feature modules (spotlight, search, saved-spots, planner, events)
  shared/
    providers/             # React contexts (firebase/, weather.tsx, actor-context.tsx)
    hooks/                 # Cross-feature hooks (use-toast, use-mobile, use-async-flow)
    services/              # Client-side Firestore helpers (firestore.ts)
    utils/                 # Pure helpers (cn, formatting) + tests
  components/              # Shared UI components (shadcn/ui based, weather, app-layout)
  lib/                     # Core utilities
    firebase-server.ts     # Server-side Firebase SDK initialization (Admin + Standard)
    firebase.ts            # Client-side Firebase Storage helpers
    sanitization.ts        # Server-side HTML sanitization (sanitize-html)
    types.ts               # Shared TypeScript types
    cache.ts               # Caching utilities
  services/                # API clients (Google Maps, weather, analytics, notifications, pricing)
    server/                # Server-only service modules
      social.ts            # Social features via Firestore Admin SDK
      firestore.ts         # Server-side Firestore helpers
      places.ts            # Google Maps place search for location tagging
  ai/                      # Genkit AI integration (genkit.ts, errors.ts)
  dataconnect-generated/   # Auto-generated Firebase Data Connect SDK (do not edit)
  test/                    # Test files, mocks, and disabled page fixtures
```

## Security Audit

Run `npm audit` regularly to check for known vulnerabilities in dependencies. Apply safe fixes with `npm audit fix`.

**Do NOT run `npm audit fix --force`** without reviewing changes — it may introduce breaking upgrades (e.g., Next.js 14 → 16, firebase-admin 13 → 10).

### Known Unresolvable Vulnerabilities

The following vulnerabilities exist in transitive dependencies and cannot be fixed without major version bumps:

| Package | Severity | Root Cause | Why It Can't Be Fixed Yet |
|---|---|---|---|
| `next` | High | DoS vectors (image optimizer, server components, HTTP smuggling) | Fix requires Next.js ≥ 16 (breaking API changes) |
| `eslint-config-next` / `glob` | High | CLI command injection in glob | Fix requires eslint-config-next ≥ 16 (tied to Next.js 16) |
| `@tootallnate/once` chain | Low | Incorrect control flow scoping | Transitive via firebase-admin → google-cloud; fix requires firebase-admin ≤ 10 (breaking downgrade) |
| `genkit` chain | Low | Transitive through google-cloud | No direct fix; depends on upstream genkit releasing patched deps |

**Mitigation**: These vulnerabilities are in transitive dependencies and mostly affect scenarios not relevant to this app's deployment (e.g., glob CLI injection requires local CLI usage). Monitor upstream releases and re-run `npm audit` periodically.

## Key Architecture Decisions

### Design System & Aesthetics
Spotlight Local follows a **"Readable over Transparent"** philosophy to maintain accessibility on top of dynamic backgrounds.

- **"WOW" Factor**: Every feature should be visually stunning. Use vibrant gradients, glassmorphism, and bold typography.
- **Soft Corner Philosophy**: Components use ultra-rounded corners. The global `--radius` is set to `2rem` (32px). Specific high-impact elements like the landing focal point use `rounded-[64px]`.
- **Weather-Aware UI**: Backgrounds are driven by real-time weather.
  - Gradients in `globals.css` map to weather states.
  - The `WeatherBackground` component handles sprite animations (clouds, rain, stars) and constellations.
- **Accessibility**: Never use opacity for primary text. Always use high-contrast foreground colors (`text-foreground`, `text-white`, etc.) and heavy background blur (`backdrop-blur-xl` or greater) to protect legibility.

### Firebase
- **Client SDK** (\`firebase\`): Initialized in \`src/shared/providers/firebase/index.ts\` — provides Auth, Firestore, Storage.
- **Server SDKs** (\`firebase-admin\` and \`firebase\`): Initialized in \`src/lib/firebase-server.ts\`.
  - \`firebase-admin\` is used by Server Actions for privileged operations.
  - Standard \`firebase\` JS SDK is used on the server to support **Firebase Data Connect**.
  - Both are emulator-aware and follow the \`NEXT_PUBLIC_USE_FIREBASE_EMULATORS\` flag.

### Sanitization
- **Server-side**: Uses `sanitize-html` (`src/lib/sanitization.ts`)
- **Client-side**: Uses `dompurify` (`src/components/sanitized-html.tsx`)
- Do **not** use `isomorphic-dompurify` (has broken jsdom dependencies)

### Environment Variables
- `NEXT_PUBLIC_*` vars are inlined at build time — must be present during `npm run build`
- Server-side secrets are only available at runtime (API routes, Server Actions)
- The `check-env.mjs` script reads `.env.example` to determine required variables
- At least one AI credential is required: `GEMINI_API_KEY`, `VERTEX_API_KEY`, `GOOGLE_APPLICATION_CREDENTIALS`, `FIREBASE_SERVICE_ACCOUNT`, or `FIREBASE_SERVICE_ACCOUNT_BASE64`

## Firebase Emulators

For local development with Firebase emulators:

1.  **Start the Emulator Suite**:
    ```bash
    firebase emulators:start
    ```
    This starts Auth (9099), Firestore (8080), Storage (9199), and Data Connect (9399) emulators.

2.  **Enable Emulator Connection in the App**:
    In your `.env.local`, set:
    ```env
    NEXT_PUBLIC_USE_FIREBASE_EMULATORS="true"
    ```
    When this flag is `"true"` and `NODE_ENV === 'development'`:
    - The **Client SDK** (browser) will connect to the local emulators.
    - The **Admin SDK** (Server Actions/API routes) will also connect to the local emulators, bypassing the need for a production Service Account.

If this flag is `"false"` (default), the app will attempt to connect to your **production** Firebase project. In this mode, Server Actions will fail with `16 UNAUTHENTICATED` unless you have provided a valid Service Account via `GOOGLE_APPLICATION_CREDENTIALS` or `FIREBASE_SERVICE_ACCOUNT`.

### Listener Stability (WSL / Unstable Local Networks)

If Firestore listeners flap or disconnect frequently in local environments (including WSL-hosted dev setups), enable long-poll behavior:

```env
# Auto-detect long polling when WebChannel is unstable
NEXT_PUBLIC_FIRESTORE_AUTO_DETECT_LONG_POLLING="true"

# Optional hard force mode (stronger fallback)
NEXT_PUBLIC_FIRESTORE_FORCE_LONG_POLLING="true"
```

Notes:
- Keep `NEXT_PUBLIC_FIRESTORE_FORCE_LONG_POLLING` off unless needed; forced mode can increase latency.
- Firestore client traffic remains TLS-protected by Firebase SDK defaults.
- The app now retries transient listener failures with bounded backoff while preserving previously loaded data.

## Testing

Tests use **Vitest** with **jsdom** environment and **React Testing Library**.

```bash
# Run all tests
npx vitest run

# Run with watch mode
npm test

# Run specific test file
npx vitest run src/test/sanitization.test.ts
```

Test files are in `src/test/` and co-located test files (`*.test.ts`) exist in `src/lib/`.

## Linting

```bash
npm run lint
```

Uses ESLint 8.x with `next/core-web-vitals` and `next/typescript` configs. ESLint 9.x is **not** compatible with Next.js 14.

## Environment Setup Details

See [`.env.example`](../.env.example) for all required variables. See [`docs/DEPLOYMENT.md`](./DEPLOYMENT.md) for production deployment instructions.

### Service Account (for server-side AI/Admin)

Choose **one** method:
1. **File path**: Save JSON as `service-account-file.json`, set `GOOGLE_APPLICATION_CREDENTIALS=./service-account-file.json`
2. **Inline JSON**: Set `FIREBASE_SERVICE_ACCOUNT='{"type":"service_account",...}'`
3. **Base64**: Set `FIREBASE_SERVICE_ACCOUNT_BASE64="<base64-encoded-json>"`

The Admin SDK tries each method in order (inline JSON → base64 → file path → fallback to application default credentials).

## Firestore Indexes

Composite indexes required by the social features are defined in `firestore.indexes.json`. After making changes, deploy them:

```bash
firebase deploy --only firestore:indexes
```

If you add a new query that uses composite ordering or compound `where()` clauses, add the matching index definition to `firestore.indexes.json` and re-deploy.

## Data Model — Users Collection

When a user signs up (via `handleUserCreation` in `src/app/auth/server-actions.ts`), the following fields are written to `users/{uid}`:

| Field | Type | Description |
|---|---|---|
| `id` | string | Firebase Auth UID |
| `name` | string | User's display name (from auth provider) |
| `displayName` | string | Same as `name`; kept for backward compatibility |
| `username` | string | Lowercased URL-friendly identifier derived from display name |
| `email` | string | User's email address |
| `photoURL` | string \| null | Profile photo URL from auth provider |
| `reviewIds` | string[] | IDs of reviews authored by the user |
| `searchIds` | string[] | IDs of searches saved by the user |

The `searchUsers()` function in `social.ts` queries on `username` and `displayName` fields for prefix matching. Ensure these fields are populated for user search to work.
