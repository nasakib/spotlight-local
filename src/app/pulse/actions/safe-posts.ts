'use server';

import { revalidatePath } from 'next/cache';
import { FieldValue } from 'firebase-admin/firestore';

import { authedAction, publicAction } from '@/lib/safe-action';
import { getAdminFirestore } from '@/lib/firebase-server';
import { COLLECTIONS } from '@/lib/collections';
import {
  CreatePublicPostInput,
  CreatePublicPostOutput,
  SearchLocalPulseInput,
  SearchLocalPulseOutput,
} from '@/lib/schemas/posts';
import { ai, EMBEDDER } from '@/ai/genkit';
import { getPostsIndex } from '@/lib/pinecone/client';
import { boundingBoxFromRadius } from '@/lib/geo/bounding-box';

/**
 * createPublicPost
 * ----------------
 * Type-safe wrapper around the existing post creation logic.
 *
 *  - Writes to Firestore and returns IMMEDIATELY (no embedding work here).
 *  - The post is always created with `visibility: 'public'`. Private,
 *    end-to-end-encrypted posts MUST go through a separate private-plan
 *    action which never touches this code path. Enforcing that invariant
 *    at the schema/action boundary is half of the E2E privacy guarantee
 *    (the other half is the Cloud Function trigger filter).
 *  - Vectorisation is performed asynchronously by the
 *    `vectorizePost` Cloud Function listening on `social_posts/{id}`.
 */
export const createPublicPost = authedAction
  .metadata({ actionName: 'createPublicPost' })
  .inputSchema(CreatePublicPostInput)
  .outputSchema(CreatePublicPostOutput)
  .action(async ({ parsedInput, ctx }) => {
    const db = await getAdminFirestore();
    const { content, lat, lon } = parsedInput;

    const docRef = await db.collection(COLLECTIONS.SOCIAL_POSTS).add({
      content,
      authorUserId: ctx.uid,
      authorBusinessPageId: null,
      latitude: lat,
      longitude: lon,
      visibility: 'public' as const,
      // The Cloud Function uses this flag to know it still owes work.
      vectorized: false,
      upvoteCount: 0,
      downvoteCount: 0,
      commentCount: 0,
      repostCount: 0,
      mediaType: 'none',
      createdAt: FieldValue.serverTimestamp(),
    });

    revalidatePath('/pulse');

    return {
      ok: true as const,
      firestoreId: docRef.id,
      queuedForVectorization: true,
    };
  });

/**
 * searchLocalPulse
 * ---------------
 * Natural-language semantic search constrained to a geographic radius.
 *
 *  1. Embed the user's query with Genkit (Vertex AI text embeddings).
 *  2. Query Pinecone with a metadata filter that approximates the radius
 *     using a bounding box on `lat`/`lon`.
 *  3. Return ONLY firestoreIds + scores. Hydration of the actual post
 *     content happens via a normal Firestore read in the caller, so the
 *     vector store never has to know what the post says.
 *
 *  Private (E2E) posts are excluded by construction: they are never
 *  indexed, so Pinecone cannot return them.
 */
export const searchLocalPulse = publicAction
  .metadata({ actionName: 'searchLocalPulse' })
  .inputSchema(SearchLocalPulseInput)
  .outputSchema(SearchLocalPulseOutput)
  .action(async ({ parsedInput }) => {
    const { query, lat, lon, radiusKm, topK } = parsedInput;

    const embedResult = await ai.embed({
      embedder: EMBEDDER,
      content: query,
    });
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const embedding = Array.isArray(embedResult) ? (embedResult as any)[0]?.embedding : (embedResult as any).embedding;

    const box = boundingBoxFromRadius(lat, lon, radiusKm);

    const result = await getPostsIndex().query({
      vector: embedding,
      topK,
      includeMetadata: true,
      filter: {
        lat: { $gte: box.minLat, $lte: box.maxLat },
        lon: { $gte: box.minLon, $lte: box.maxLon },
      },
    });

    const matches = (result.matches ?? []).flatMap((m) => {
      const md = m.metadata as
        | { firestoreId?: string; lat?: number; lon?: number; createdAt?: number }
        | undefined;
      if (!md || typeof md.lat !== 'number' || typeof md.lon !== 'number') return [];
      return [{
        firestoreId: String(md.firestoreId ?? m.id),
        score: m.score ?? 0,
        lat: md.lat,
        lon: md.lon,
        createdAt: typeof md.createdAt === 'number' ? md.createdAt : 0,
      }];
    });

    return { ok: true as const, matches };
  });

