import { z } from 'zod';

/**
 * Visibility model for posts.
 *
 *  - `public`      → indexed in Firestore + Pinecone (semantic search eligible)
 *  - `private_e2e` → end-to-end encrypted "Private Plan" content. MUST NEVER
 *                    be embedded, vectorised or sent to any third-party
 *                    AI service. Enforced at:
 *                      1. createPublicPost (rejects this value),
 *                      2. the Cloud Function trigger (early return),
 *                      3. searchLocalPulse (filter excludes them).
 */
export const PostVisibility = z.enum(['public', 'private_e2e']);
export type PostVisibility = z.infer<typeof PostVisibility>;

const Latitude = z.number().min(-90).max(90);
const Longitude = z.number().min(-180).max(180);

/** Input to the `createPublicPost` server action. */
export const CreatePublicPostInput = z.object({
  idToken: z.string().min(10),
  content: z.string().trim().min(1).max(2_000),
  lat: Latitude,
  lon: Longitude,
});
export type CreatePublicPostInput = z.infer<typeof CreatePublicPostInput>;

/** Standardised output envelope returned by `createPublicPost`. */
export const CreatePublicPostOutput = z.object({
  ok: z.literal(true),
  firestoreId: z.string(),
  /** When `true`, the post is queued for async vectorisation. */
  queuedForVectorization: z.boolean(),
});
export type CreatePublicPostOutput = z.infer<typeof CreatePublicPostOutput>;

/** Input to the `searchLocalPulse` server action. */
export const SearchLocalPulseInput = z.object({
  query: z.string().trim().min(2).max(200),
  lat: Latitude,
  lon: Longitude,
  /** Search radius in kilometres. */
  radiusKm: z.number().positive().max(50).default(5),
  topK: z.number().int().positive().max(50).default(20),
});
export type SearchLocalPulseInput = z.infer<typeof SearchLocalPulseInput>;

/** Standardised output envelope returned by `searchLocalPulse`. */
export const SearchLocalPulseOutput = z.object({
  ok: z.literal(true),
  matches: z.array(
    z.object({
      firestoreId: z.string(),
      score: z.number(),
      lat: z.number(),
      lon: z.number(),
      createdAt: z.number(),
    }),
  ),
});
export type SearchLocalPulseOutput = z.infer<typeof SearchLocalPulseOutput>;

