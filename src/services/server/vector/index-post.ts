import { getPostsIndex } from '@/lib/pinecone/client';
import { getAdminFirestore } from '@/lib/firebase-server';
import { COLLECTIONS } from '@/lib/collections';
import { generateEmbedding } from './embeddings';
import { calculateGeohash } from '@/services/server/geohash';
import { createLogger } from '@/lib/logger';

const log = createLogger('vector');

/**
 * Vectorisation for social posts, moved out of the Cloud Function path.
 *
 * The original deploy used a Firestore trigger in functions/src/pinecone. The
 * self-hosted edition has no Functions runtime, so the same gate and upsert run
 * inline after the document is written. Failures are non-fatal: a post must
 * never fail to publish because the index is unavailable.
 */

export interface VectorisablePost {
  content: string;
  latitude: number | null;
  longitude: number | null;
  showOnMap: boolean;
  city?: string | null;
  state?: string | null;
  geohash?: string | null;
}

/**
 * Privacy boundary: only posts explicitly shown on the map, with text and
 * coordinates, are ever embedded. Anything ambiguous fails closed.
 */
export function isEligibleForVectorization(post: VectorisablePost): boolean {
  if (!post.showOnMap) return false;
  if (typeof post.content !== 'string' || post.content.trim().length === 0) return false;
  if (typeof post.latitude !== 'number' || typeof post.longitude !== 'number') return false;
  return true;
}

export async function indexSocialPostForSearch(
  firestoreId: string,
  post: VectorisablePost
): Promise<{ status: 'skipped' | 'upserted' | 'failed' }> {
  if (!isEligibleForVectorization(post)) return { status: 'skipped' };

  try {
    const latitude = post.latitude as number;
    const longitude = post.longitude as number;
    const embedding = await generateEmbedding(post.content);
    await getPostsIndex().upsert([{
      id: firestoreId,
      values: embedding,
      metadata: {
        firestoreId,
        type: 'post',
        // A short preview is what vectorSearch returns to the concierge; the
        // full post body never leaves Firestore.
        content_preview: post.content.trim().slice(0, 240),
        latitude,
        longitude,
        geohash_prefix: post.geohash?.slice(0, 4) || calculateGeohash(latitude, longitude, 4),
        ...(post.city ? { city: post.city } : {}),
        ...(post.state ? { state: post.state } : {}),
        createdAt: Date.now(),
      },
    }]);

    try {
      const db = await getAdminFirestore();
      await db.collection(COLLECTIONS.SOCIAL_POSTS).doc(firestoreId).update({
        vectorized: true,
        vectorizedAt: new Date(),
      });
    } catch {
      // The vector is written; the audit flag is best-effort.
    }
    return { status: 'upserted' };
  } catch (error) {
    log.warn('[vector] failed to index post ' + firestoreId + ':', (error as Error).message);
    return { status: 'failed' };
  }
}

export async function removeSocialPostFromSearch(firestoreId: string): Promise<void> {
  try {
    await getPostsIndex().deleteOne(firestoreId);
  } catch (error) {
    log.warn('[vector] failed to remove post ' + firestoreId + ':', (error as Error).message);
  }
}
