# AI Agent Context — Spotlight Local

Audience: AI coding assistants and automated coding agents.
Humans should use `README.md` and `docs/DEVELOPMENT.md`.

## Tech Stack
- **Framework**: Next.js 15 (App Router only, no Pages Router)
- **Language**: TypeScript
- **Styling**: Tailwind CSS 3 + shadcn/ui components
- **Backend**: Firebase (Auth, Firestore, Storage, App Hosting)
- **AI**: Google Genkit 1.x with Vertex AI (Gemini) via `@genkit-ai/google-genai`
- **APIs**: Google Maps (Places, Geocoding), OpenWeatherMap
- **Testing**: Vitest 4.x + React Testing Library + jsdom
- **Linting**: ESLint 9.x with `next/core-web-vitals` + `next/typescript` flat configs
- **Package manager**: npm (lockfile: `package-lock.json`)

## Build & Test
```bash
npm ci               # Install (use ci, not install, for reproducible builds)
npm run build        # Production build (includes check-env)
npx vitest run       # Run tests
npm run lint         # ESLint
```

## AI Agent Working Agreement
- Keep changes scoped and minimal for the task.
- Prefer updating existing docs and code patterns over introducing new structure.
- Run repo validation commands after meaningful code changes:
  - `npm run lint`
  - `npm run build`
  - `npx vitest run`
- Do not commit secrets, service account JSON, or API keys.
- Run `npm audit` periodically to check for new vulnerabilities; apply safe fixes with `npm audit fix`.

## Key Files
- `src/lib/firebase-admin.ts` — Server-side Firebase Admin init (supports inline JSON, base64, file path, and ADC)
- `src/shared/providers/firebase/` — Client-side Firebase init + React contexts (config, provider, client-provider, error-emitter)
- `src/shared/providers/actor-context.tsx` — Actor context that loads real user + business actors from Firestore (no mocks)
- `src/lib/actor-auth.ts` — Actor ownership checks for USER and BUSINESS server actions
- `src/lib/server-auth.ts` — ID token verification plus `assertUser` and `assertActorAccess`
- `src/lib/authed-action.ts` — Server action wrapper that decodes the Firebase ID token and forwards the authenticated UID
- `src/lib/sanitization.ts` — Server-side HTML sanitization (sanitize-html)
- `src/components/sanitized-html.tsx` — Client-side sanitization (dompurify)
- `src/ai/genkit.ts` — Genkit AI initialization and flow definitions
- `src/services/server/social.ts` — Social features (posts, likes, reposts, connections, messaging, tribes, user search) via Firestore Admin SDK
- `src/services/server/firestore.ts` — Server-side Firestore helpers (plans, recommendations, user profiles, etc.)
- `src/services/server/places.ts` — Server-side Google Maps place search for location tagging
- `src/app/auth/server-actions.ts` — User creation/update on sign-in/sign-up (stores `name`, `displayName`, `username`, `photoURL`, `email`)
- `firestore.indexes.json` — Composite index definitions for social queries (deploy with `firebase deploy --only firestore:indexes`)
- `next.config.js` — Webpack aliases, CSP headers, image remote patterns
- `.github/workflows/app-hosting-release.yml` — CI/CD deployment workflow
- `apphosting.yaml` — Firebase App Hosting configuration
- `scripts/check-env.mjs` — Environment variable validation (reads .env.example)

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
    locality/                # AI-curated local pulse / events / deals
    business/                   # Business portal (dashboard, analytics, offerings)
    for-businesses/             # Marketing landing for business owners
    signin/ signup/             # Auth pages (thin wrappers around features/auth/components/auth-card.tsx)
    api/                        # API routes (ip-location, events/recommendations, etc.)
  features/                # Feature modules (spotlight, search, saved-spots, planner, events)
  shared/
    providers/             # React contexts (firebase/, weather.tsx, actor-context.tsx)
    hooks/                 # Cross-feature hooks (use-toast, use-mobile, use-async-flow)
    services/              # Client-side Firestore helpers (firestore.ts)
    utils/                 # Pure helpers (cn, formatting) + tests
  components/              # Shared UI components (shadcn/ui based, sanitized-html, weather, app-layout)
  lib/                     # Core utilities (firebase-admin, sanitization, types, cache)
  services/                # API clients (google-maps, weather, analytics, notifications, pricing)
    server/                # Server-only clients (social.ts, firestore.ts, places.ts)
  ai/                      # Genkit AI integration (genkit.ts, errors.ts)
  dataconnect-generated/   # Auto-generated Firebase Data Connect SDK (do not edit)
  test/                    # Test files, mocks, and disabled page fixtures
```

## Important Conventions
- Server-side sanitization uses `sanitize-html`; client-side uses `dompurify`. Do NOT use `isomorphic-dompurify`.
- `'use server'` directive is ONLY for actual Server Actions (functions called from client components via RPC). Do not add it to files that export regular utilities.
- All secrets go in `.env.local` (gitignored) or GitHub Secrets. Never in `.env.production` or `.env.example`.
- The `check-env.mjs` script derives required vars from `.env.example` — keep placeholder entries there for any new env var.
- Firebase App Hosting secrets are referenced in `apphosting.yaml` using `secret:` syntax pointing to Google Secret Manager.
- `check-env` requires at least one AI credential: `GEMINI_API_KEY`, `VERTEX_API_KEY`, `GOOGLE_APPLICATION_CREDENTIALS`, `FIREBASE_SERVICE_ACCOUNT`, or `FIREBASE_SERVICE_ACCOUNT_BASE64`.
- Social features (posts, likes, reposts, connections, messaging, tribes, user search) use **Firestore Admin SDK** via `src/services/server/social.ts`. Collections: `social_posts`, `connections`, `chat_threads`, `tribes`. Do NOT use the Firebase Data Connect client SDK for social data.
- User documents in the `users` collection must include: `id`, `name`, `displayName`, `username`, `email`, `photoURL`. The `handleUserCreation` server action in `src/app/auth/server-actions.ts` is the canonical place where these fields are set.
- Firestore composite indexes are defined in `firestore.indexes.json`. Deploy them with `firebase deploy --only firestore:indexes`.
- The `ActorProvider` loads real business profiles from Firestore instead of mocks. If a user owns a business, both a USER and BUSINESS actor appear in the sidebar switcher.
- When a Server Action receives `activeActor.id`, do not assume it matches the decoded Firebase UID. USER actors map to auth UIDs; BUSINESS actors map to business document IDs and must be authorized through `businesses/{id}.ownerId` via `assertActorAccess` or `assertActorOwnership`.
- Messaging actions must enforce thread access on the server before returning thread info/messages or mutating a thread. Client-selected actor IDs and Firestore listeners are not authorization boundaries.

## Navigation Architecture (post May 14, 2026)
- **Sidebar (`src/components/sidebar.tsx`)** is intentionally lean: My Profile, Discover (Pulse/Local Pulse/Search), Messages, and a collapsible **Planners** group (Daily / Group / Conditional / **AI Concierge**), plus the Business cluster. Search, Find People, Tribes, Calendar, Verification, and Directory have been **removed** from the sidebar.
- **Header (`src/components/header.tsx`)** hosts the global search bar (`src/components/global-search-bar.tsx`) — debounced people search with `searchUsersAction` plus an Enter-to-submit AI semantic places search (deep-links to `/search?q=...`). Press `/` anywhere to focus it.
- **NotificationBell (`src/components/notification-bell.tsx`)** has a footer with **Tribes** and **Calendar** quick-access tiles — these are how users reach those routes from anywhere in the app.
- **MobileBottomNav (`src/components/mobile-bottom-nav.tsx`)** is rendered by `app-layout.tsx` and shown only `< md`: 5 destinations (Pulse, Search, Concierge FAB, Tribes, Calendar).
- **Pulse Spotlight tab** has pill chips for Directory / Verification / Tribes / Calendar above the composer (`src/features/pulse/components/pulse-page.tsx`).
- The shared **AuthCard** (`src/features/auth/components/auth-card.tsx`) powers both `/signin` and `/signup`; the page files are 17-line `Suspense` wrappers.

## Security & Audit
- Run `npm audit` to check for known vulnerabilities in dependencies.
- Safe fixes can be applied with `npm audit fix`; do NOT use `--force` without reviewing breaking changes.
- Known unresolvable vulnerabilities (as of last audit):
  - **next** (high): DoS vectors in Next.js 14.x — fix requires upgrading to Next.js 16 (breaking).
  - **eslint-config-next / glob** (high): Transitive glob CLI injection — fix requires eslint-config-next 16.x (requires Next.js 16).
  - **@tootallnate/once** chain (low): Transitive through firebase-admin → google-cloud — fix requires downgrading firebase-admin to 10.x (breaking).
  - **genkit** chain (low): Transitive through genkit → @genkit-ai/firebase → google-cloud — no direct fix available.
- These are all transitive or require major version bumps. Monitor upstream releases for patches.

## Deployment
- Push to `production` branch triggers GitHub Actions CI/CD
- Requires `FIREBASE_SERVICE_ACCOUNT_B64` (or `FIREBASE_SERVICE_ACCOUNT`) GitHub Secret
- Service account needs Firebase Admin, App Hosting Admin, Cloud Run Admin, and Project IAM Admin roles
- After code changes, deploy Firestore indexes: `firebase deploy --only firestore:indexes`
- See `docs/DEPLOYMENT.md` for full details
