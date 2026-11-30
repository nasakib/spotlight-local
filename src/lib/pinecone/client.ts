import { getVectorIndex, type VectorNamespace } from '@/lib/vector';

/**
 * Lean metadata stored alongside each post vector.
 *
 * IMPORTANT: We deliberately DO NOT store post body text in the index. The
 * index only learns the canonical Firestore id, coarse coordinates and a
 * timestamp, so a leaked vector file reveals no user content.
 */
export interface PostVectorMetadata extends Record<string, string | number | undefined> {
  firestoreId: string;
  type: 'post';
  content_preview: string;
  latitude: number;
  longitude: number;
  geohash_prefix: string;
  city?: string;
  state?: string;
  createdAt: number;
}

/**
 * Default-namespace handle for post vectors.
 *
 * Historically this returned a Pinecone Index; it now returns the
 * backend-agnostic namespace so the same call works against the local store.
 */
export function getPostsIndex(): VectorNamespace {
  return getVectorIndex().namespace('default');
}
