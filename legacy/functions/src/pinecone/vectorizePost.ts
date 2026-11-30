import { logger } from 'firebase-functions';
import { getFirestore } from 'firebase-admin/firestore';

import { ai, EMBEDDER } from '../genkit/embedder';
import { getPostsIndex, type PostVectorMetadata } from './client';

/**
 * The shape of a post document we care about for vectorisation.
 * Everything else on the doc is ignored on purpose.
 */
interface PostDoc {
  content?: string;
  latitude?: number;
  longitude?: number;
  showOnMap?: boolean;
  vectorized?: boolean;
  createdAt?: FirebaseFirestore.Timestamp;
}

/**
 * Decide whether a freshly-created post should ever be sent to the
 * Genkit / Pinecone pipeline.
 *
 * THIS IS THE E2E PRIVACY BOUNDARY. Any document that fails this gate
 * MUST NOT have its content embedded, sent to Vertex AI, or written to
 * Pinecone in any form. Failing closed is intentional: an unrecognised
 * `visibility` value is treated as private.
 */
export function isEligibleForVectorization(post: PostDoc): boolean {
  if (!post.showOnMap) return false;
  if (typeof post.content !== 'string' || post.content.trim().length === 0) return false;
  if (typeof post.latitude !== 'number' || typeof post.longitude !== 'number') return false;
  return true;
}

/**
 * Embed the post content and upsert a single vector into Pinecone.
 *
 * Failures are logged but never re-thrown above the trigger boundary —
 * we don't want a Pinecone outage to wedge the entire function runtime
 * or trigger infinite Firestore retries.
 */
export async function vectorizePost(
  firestoreId: string,
  post: PostDoc,
): Promise<{ status: 'skipped' | 'upserted' | 'failed'; reason?: string }> {
  if (!isEligibleForVectorization(post)) {
    logger.info('vectorizePost: skipping ineligible post', {
      firestoreId,
      showOnMap: post.showOnMap,
    });
    return { status: 'skipped', reason: 'ineligible' };
  }

  try {
    const result = await ai.embed({ embedder: EMBEDDER, content: post.content! });
    const embedding = Array.isArray(result) ? (result as any)[0]?.embedding : (result as any).embedding;
    if (!embedding || embedding.length === 0) {
      throw new Error('Empty embedding returned by Vertex AI.');
    }

    const metadata: PostVectorMetadata = {
      firestoreId,
      lat: post.latitude!,
      lon: post.longitude!,
      createdAt: post.createdAt?.toMillis() ?? Date.now(),
      // NOTE: post.content is intentionally NOT stored.
    };

    await getPostsIndex().upsert([{ id: firestoreId, values: embedding, metadata }]);

    // Mark the doc so we can audit / re-process selectively.
    await getFirestore().collection('social_posts').doc(firestoreId).update({
      vectorized: true,
      vectorizedAt: new Date(),
    });

    return { status: 'upserted' };
  } catch (err) {
    logger.error('vectorizePost: failed', { firestoreId, err });
    // Best-effort: record the failure so a backfill job can pick it up.
    await getFirestore()
      .collection('social_posts')
      .doc(firestoreId)
      .update({
        vectorized: false,
        vectorizationError: err instanceof Error ? err.message : String(err),
      })
      .catch(() => {/* swallow secondary failure */});
    return { status: 'failed', reason: err instanceof Error ? err.message : 'unknown' };
  }
}
