
# Expected Flow for Asynchronous & AI Operations

This document outlines the standard architectural pattern for handling asynchronous operations, particularly those involving AI model calls, within this application. Adhering to this flow ensures a robust user experience, prevents race conditions, and provides clear, consistent error handling.

## The Problem: Race Conditions and UI Inconsistency

Many features in this app (e.g., the AI Planner) involve asynchronous operations that can take several seconds to complete. Without a standard handling pattern, several issues can arise:
- **Race Conditions:** A user might click a "generate" button multiple times before the first operation completes, firing off multiple, redundant, and costly AI requests.
- **Inconsistent State:** The UI may not provide clear pulseback that an operation is in progress, leaving the user confused.
- **Unhandled Errors:** Server-side errors or failed AI generations might not be communicated clearly to the user, leading to a frustrating dead-end.

## The Solution: Client-Side State Management & Idempotency

We will adopt a two-fold strategy to manage these operations.

### 1. Client-Side UI State Management (The Standard for All Async Calls)

This is the frontline defense and must be implemented for all asynchronous actions triggered by the user.

**Flow:**
1.  **Initialize Loading State:** The component initiating the call must maintain a `loading` state (e.g., `const [isLoading, setIsLoading] = useState(false);`).
2.  **Set Loading to `true`:** Before the asynchronous function is called, set the loading state to `true`.
3.  **Disable UI Triggers:** While the loading state is `true`, disable the interactive elements that triggered the action (e.g., buttons, forms). This provides clear visual pulseback to the user and prevents duplicate submissions.
4.  **Execute Async Call:** Perform the asynchronous operation within a `try...catch...finally` block.
5.  **Handle Errors:** In the `catch` block, display a user-friendly error message (e.g., using a toast notification) and log the actual error for debugging.
6.  **Set Loading to `false`:** The `finally` block **must** set the loading state back to `false`, ensuring that the UI becomes interactive again, regardless of whether the operation succeeded or failed.

**Reference Implementations:**
- `src/app/planner/page.tsx` (AI planner submit)
- `src/components/result-card.tsx` (saving a spot)
- `src/components/plan-chat.tsx` (tribe chat composer)
- `src/app/page.tsx` (landing CTA auth flow)
- `src/features/search/server/actions.ts` (Gemini “best spot” summarizer for guests/signed-in users)

### 2. Server-Side Idempotency (For Critical or Costly Operations)

For operations that are particularly costly (like generative AI calls) or have significant side effects, client-side prevention is not enough. A network glitch could cause a request to be retried, bypassing the UI lock. In these cases, the server-side action should be made idempotent.

**Flow:**
1.  **Generate Idempotency Key:** Before making the request, the client generates a unique identifier (e.g., using a UUID library).
2.  **Send Key with Request:** This unique key is included in the payload of the server action or API call.
3.  **Check and Store Key:** The server-side logic first checks if an operation with this key has already been processed (e.g., by checking a cache or a `processed_events` database table).
    - If the key has been seen, the server does not re-run the expensive operation. Instead, it can return the previously generated result or a status indicating the original operation is still in progress.
    - If the key is new, the server stores the key and then begins processing the operation.

This server-side pattern ensures that an operation is performed exactly once, providing a critical layer of robustness.

## Operational Helpers

- **Weather prerequisites:** The animated background uses OpenWeatherMap. Before running the app or filing bugs about missing weather data, run `npm run check-weather -- "City, ST"` to confirm `OPENWEATHERMAP_API_KEY` is set and valid. The script reads `.env.local`, hits the API, and prints any configuration errors up front.
- **Location fallbacks:** Any UI that relies on precise `navigator.geolocation` (e.g., `/search`) should offer a network/IP fallback (see `/api/ip-location`) and reuse the same toast-driven async flow described above.
