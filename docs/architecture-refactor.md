# Spotlight Local Architecture Refresh

## Why this change

- The product brief (`docs/blueprint.md:5-18`) locks our scope to five guest-friendly experiences: location intent capture, resilient location detection, AI “Spotlight pick” synthesis, rich result cards, and map deep links. Delivering those flows today requires hopping between `src/app`, `src/components`, `src/services`, `src/lib`, and legacy `src/pages`, which increases cognitive load for both humans and AI agents.
- Operational notes (`docs/expected-flow.md:2-52`) and the AI dev log (`docs/ai-developer-log.md:4-82`) already define canonical async/AI behaviors, but those conventions live in prose rather than code structure, so teams keep rediscovering where to place state, hooks, and server actions.
- `docs/backend.json` models users, searches, locations, and reviews in a way that aligns with the front-of-house flows, yet our codebase still scatters Firestore/Data Connect logic between `services`, `app/*/actions.ts`, and component-local hooks, making it hard to enforce ownership and security rules.

The goal is to fold those documents into the filesystem so every feature lives in one predictable spot—easier to navigate manually and far simpler for AI coding assistants to reason about.

## Target top-level layout

```
src/
  app/                  # Next.js routes/layouts only
    (marketing pages, route groups, loading/error UI)
  features/
    search/
    spotlight/
    saved-spots/
    planner/
    events/
  shared/
    ui/                 # design system wrappers
    hooks/              # cross-feature React hooks
    services/           # Firestore/DataConnect/REST clients
    providers/          # context + app-wide state (weather, firebase, theme)
    utils/              # pure helpers (cn, formatting, guards)
  server/               # server actions + API route logic (mirrors features)
  styles/               # tailwind config fragments + globals
```

Key rules:

1. **Routes stay thin.** Files in `src/app/**/page.tsx` should only compose feature components, pull search params, and wire metadata. Anything with state/side-effects moves into the relevant `features/*`.
2. **Feature folders own their stack.** Each folder keeps `components/`, `hooks/`, `types.ts`, and `index.ts` barrel exports so AI agents can import `@/features/search` and get everything they need.
3. **Server/client symmetry.** Every feature that hits the network gets `server/` (server actions, API routers) plus `client/` (hooks/components). Server files import only from `shared/services` or other server modules; client files never reach into `server/`.

## Feature breakdown

| Feature | Responsibilities | Existing touchpoints to migrate |
|---------|------------------|---------------------------------|
| `features/spotlight` | AI “best spot” hero card, weather/time theming handoff, navigation links | `src/features/spotlight/components/landing-page.tsx`, `src/components/weather-*` |
| `features/search` | predictive intent input, `/api/ip-location` fallback, dispatch to Gemini summarizer, list of alternates, CTA to save/route | `src/features/search/**` |
| `features/saved-spots` | CRUD against `/users/{id}/saved_spots`, membership gate, list & card interactions | `src/features/saved-spots/components/saved-spots-page.tsx`, `src/shared/services/firestore.ts` |
| `features/planner` | AI itinerary builder, idempotent server flows, chat | `src/features/planner/components/planner-page.tsx`, `src/features/planner/server/actions.ts` |
| `features/events` | Recommendations client/server pair, `/api/events/recommendations`, toast handling | `src/features/events/**` |

Each feature exports three entry points:

> ✅ `features/spotlight`, `features/search`, `features/saved-spots`, `features/planner`, and `features/events` now follow this layout. Use them as canonical references when migrating any remaining feature folders.

```
// features/<name>/index.ts
export * from './components';
export * from './hooks';
export * from './types';

// server/actions mirror feature boundaries
src/server/<name>/<action>.ts
```

## Shared layers

- `shared/providers`: `firebase`, `weather`, `theme`, `sidebar` contexts. Providers follow the SSR-safe pattern described in the AI dev log (`docs/ai-developer-log.md:45-58`).
- `shared/services`: Firestore Admin, client SDK wrappers, Google Maps, OpenWeatherMap, Genkit flows. Group by domain (`firestore/user`, `maps/places`, `ai/spotlight`). This makes it trivial for AI code to find the right client without re-implementing fetch logic.
- `shared/hooks`: only UI-agnostic hooks (e.g., `useAsyncFlow` to codify `docs/expected-flow.md:21-28` once).
- `shared/ui`: shadcn-based primitives, plus composite components (e.g., `Alert`, `Card`) re-exported with `forwardRef` for consistent design language noted in `docs/blueprint.md:12-19`.
- `shared/utils`: `cn`, formatting, guards, idempotency helpers.

## Async + AI conventions baked into code

1. Create `shared/hooks/useAsyncFlow.ts` implementing the six-step pattern from `docs/expected-flow.md:21-28` so every feature can do:

   ```ts
   const { run, isLoading } = useAsyncFlow(action, { onError: toastError });
   await run(payload);
   ```

2. Provide `server/idempotency/store.ts` to wrap the server-side key recording described in `docs/expected-flow.md:40-47`.

3. Export `shared/constants/permissions.ts` to keep guest vs member checks consistent with the guest requirements in `docs/blueprint.md:5-10` and the log entries on 2025‑11‑07 (`docs/ai-developer-log.md:60-82`).

## Migration plan

1. **Stabilize shared utilities**
   - Move `src/lib/utils.ts`, `src/hooks`, `src/shared/services/firestore.ts`, and weather/firebase providers into `shared/{utils,hooks,services,providers}` with barrel exports.
   - Add eslint import aliasing (`tsconfig.json` + `eslint`) so `@/shared/...` resolves cleanly.

2. **Feature-scope the heaviest flows first**
   - Extract `features/search` (route + server action + result cards). Update `src/app/search/page.tsx` to import from the feature barrel so routing continues to work.
   - Repeat for `features/events` (includes `/api/events/recommendations` so client/server live together).

3. **Delete legacy surface**
   - Remove `src/pages/_document.tsx` once all Next 13+ features sit in `app/`.
   - Ensure no imports reach into deleted folders before pruning.

4. **Document the structure**
   - Update `README.md` with the new tree and cross-link this file plus `docs/expected-flow.md`.
   - Add CODEOWNERS-style notes per feature if desired (humans + AI appreciate clear ownership).

Following this phased approach keeps production stable while converging on a layout that mirrors the blueprint, async guidelines, and backend schema already committed to the repo.
