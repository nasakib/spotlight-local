# Shared Layers cheat sheet

- `src/shared/providers`: Firebase (`firebase/*`), weather (`weather.tsx`), UI providers (`sidebar`, `theme`), actor context (`actor-context.tsx`). Used by App layout.
- `src/shared/services`: Firestore client helpers, Google Maps client, AI/genkit clients.
- `src/shared/hooks`: `use-toast`, `use-mobile`, `useAsyncFlow` (codifies docs/expected-flow).
- `src/shared/utils`: `cn`, sanitize utilities. Idempotency helpers are discussed in `docs/expected-flow.md` and implemented in `src/features/planner/server/idempotency.ts`.
- `src/services/server`: Server-only service modules — `social.ts` (Firestore Admin SDK for posts/likes/reposts/connections/messaging/tribes), `firestore.ts` (plans, recommendations), `places.ts` (Google Maps place search).
