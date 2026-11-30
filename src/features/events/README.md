# Events Feature

## Modules
- `components/event-recommendations-client.tsx`: Client UI using `useAsyncFlow` to call the API.
- `server/actions.ts`: `getEventRecommendations` (saved spots + Google Maps + Gemini) for SSR/initial props.
- `/api/events/recommendations`: thin route that delegates to the feature action.

## Flow Diagram
```
[EventRecommendationsClient]
   |-- useAsyncFlow -> fetch /api/events/recommendations
   |-- persists location to localStorage
   '-- renders cards based on `EventRecommendation[]`

[getEventRecommendations]
   |-- validate input (zod)
   |-- fetch saved spots + Google Maps venues
   '-- Gemini prompt -> structured recommendations
```
