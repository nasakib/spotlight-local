# Master Database Architecture (Firestore + Pinecone)

This document visually maps the flow of data, primary collections, server functions, and core schemas within Spotlight Local.

## 1. High-Level Architecture Flow

```mermaid
graph TD
    Client[Client Browser / PWA] -->|Next.js Server Actions| Server[Next.js App Router API]
    Server -->|Read/Write| Firestore[(Firebase Firestore)]
    Server -->|Vector Search| Pinecone[(Pinecone Vector DB)]
    Server -->|LLM Prompts| AI[Gemini / Vertex AI]
    
    Stripe[Stripe Webhooks] -->|POST| Server
    Firestore -->|Cloud Functions Trigger| CloudFunc[Firebase Cloud Functions]
    CloudFunc -->|Auto-Index| Pinecone
```

## 2. Core Firestore Collections

| Collection | Description | Key Fields |
| :--- | :--- | :--- |
| **`users`** | Individual consumer profiles. | `id`, `email`, `walletBalance`, `savedSpots`, `interests`, `demographic` |
| **`businesses`** | Profiles for local storefronts. | `id`, `ownerId`, `name`, `adCredits`, `inventory`, `incentives`, `menuItems` |
| **`posts`** | Social pulse content. | `id`, `authorId`, `content`, `geohash`, `mediaUrls`, `upvoteCount` |
| **`public_plans`**| Curated, shareable itineraries. | `id`, `proposerId`, `title`, `activities[]`, `participants[]`, `isSponsored` |
| **`offerings`** | Products, deals, or tickets. | `id`, `sellerId`, `price`, `tags`, `geohash`, `isActive` |
| **`ledger`** | Immutable financial logs. | `transactionId`, `type`, `amount`, `payerId`, `receiverId`, `signature` |
| **`transactions`**| User-facing receipt history. | `id`, `userId`, `status`, `productName`, `amount`, `receiptNumber` |

---

## 3. Data Flows & Function Mapping

### A. Authentication & User Creation
* **Flow:** User signs up via Firebase Auth -> Client calls Server Action -> Server writes to Firestore.
* **Function:** `createOrUpdateUser(uid, email, data)`
* **Parameters:** `uid: string`, `email: string`, `data: Partial<UserProfile>`
* **Result:** Creates document in `users` collection. Defaults `walletBalance` to 0 (or promotional amount for first 1,000 users).

### B. Monetization (Stripe -> Wallet)
* **Flow:** User clicks buy -> Stripe Checkout -> Stripe Webhook -> Server Action -> Firestore Transaction.
* **Webhook Route:** `/api/webhooks/stripe/route.ts`
* **Handler:** `addCreditsToActorForSession(actorId, actorType, amount, sessionId)`
* **Parameters:** `actorId: string`, `actorType: 'USER' | 'BUSINESS'`, `amount: number`, `sessionId: string`
* **Result:** 
  1. Checks `processedCreditPurchaseSessions` to prevent double-spending.
  2. Increments `walletBalance` (if USER) or `adCredits` (if BUSINESS).
  3. Writes cryptographic signature to `ledger`.

### C. Social Pulse & Geo-Querying
* **Flow:** Client opens app -> `app-layout.tsx` background prefetches pulse -> Server Action queries Firestore by Geohash.
* **Function:** `getLocalPulseAction(lat, lng, radiusMiles, limit, cursor)`
* **Parameters:** `lat: number`, `lng: number`, `radiusMiles: number`, `limit: number`, `cursor: string`
* **Result:** Converts lat/lng to Geohash bounds, queries `posts` and `public_plans`, sorts by `createdAt`, and returns `PulseItem[]`.

### D. AI Vector Search (Pinecone)
* **Flow:** Post created in Firestore -> Cloud Function triggers -> Embeddings generated -> Upserted to Pinecone.
* **Cloud Function:** `indexNewPost(snap, context)`
* **Search Function:** `vectorSearch(query, limit, filter)`
* **Result:** Allows semantic searching of local posts (e.g., "Find me a quiet coffee shop with vegan pastries").

### E. Business Offerings & Persistence
* **Flow:** Business creates offering -> Stored in Firestore -> Fetched on profile load.
* **Function:** `getOfferingsBySeller(sellerId)`
* **Parameters:** `sellerId: string`
* **Result:** Returns `Offering[]`. Note: Firestore `Timestamp` objects are strictly serialized to `ISOString` within this function to prevent Next.js hydration/serialization crashes on the client.

## 4. Security & Validation Rules
- **Authed Actions:** Any function modifying data is wrapped in `authedAction(async (userId, ...args) => {...})` which decodes the Firebase `idToken` securely on the server.
- **Ledger Signatures:** The `signLedgerEntry(payload)` utility uses HMAC to sign microtransactions, ensuring balances cannot be artificially inflated by database manipulation without the server secret.
- **Client Cache:** `src/lib/client-cache.ts` acts as a middleman between the UI and Server Actions. It uses `localStorage` to persist data between sessions, instantly hydrating the pulse while seamlessly validating against the database in the background to minimize read costs.
