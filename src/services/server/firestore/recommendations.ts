'use server';

import { getAdminFirestore } from '@/lib/firebase-server';
import { COLLECTIONS } from '@/lib/collections';
import { serializeTimestamp } from '@/services/server/db-helpers';
import type { Recommendation } from '@/lib/types';

// =================================================================
// RECOMMENDATIONS
// =================================================================

/**
 * Gets all recommendations.
 */
export async function getAllRecommendations(): Promise<Recommendation[]> {
  const db = await getAdminFirestore();
  const q = db.collection(COLLECTIONS.RECOMMENDATIONS).orderBy('createdAt', 'desc');
  const querySnapshot = await q.get();
  return querySnapshot.docs
    .map((doc) => {
      const data = doc.data();
      return {
        id: doc.id,
        ...data,
        createdAt: serializeTimestamp(data.createdAt),
      } as Recommendation;
    })
    .filter(Boolean);
}

/**
 * Gets recommendations for a specific place.
 */
export async function getRecommendationsByPlaceId(placeId: string): Promise<Recommendation[]> {
  if (!placeId) return [];
  const db = await getAdminFirestore();
  const q = db.collection(COLLECTIONS.RECOMMENDATIONS).where('placeId', '==', placeId);
  const querySnapshot = await q.get();
  const results = querySnapshot.docs
    .map((doc) => {
      const data = doc.data();
      return {
        id: doc.id,
        ...data,
        createdAt: serializeTimestamp(data.createdAt),
      } as Recommendation;
    })
    .filter(Boolean);
  return results.sort((a, b) => {
    if (!a.createdAt || !b.createdAt) return 0;
    return b.createdAt.localeCompare(a.createdAt);
  });
}

