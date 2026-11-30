'use server';

import { getAdminFirestore } from '@/lib/firebase-server';
import { sanitizeForFirestore } from '@/shared/utils/firestore';
import { COLLECTIONS, SUBCOLLECTIONS } from '@/lib/collections';
import { FieldValue } from 'firebase-admin/firestore';
import type { Establishment } from '@/lib/types';

// =================================================================
// SAVED SPOTS
// =================================================================

/**
 * Gets the saved spots for a user.
 */
export async function getSavedSpotsByUserId(userId: string): Promise<Establishment[]> {
  const db = await getAdminFirestore();
  if (!userId) {
    return [];
  }

  const spotsQuery = db.collection(COLLECTIONS.USERS).doc(userId).collection(SUBCOLLECTIONS.SAVED_SPOTS);
  const querySnapshot = await spotsQuery.get();
  return querySnapshot.docs
    .map((doc) => ({ ...(doc.data() as Establishment), id: doc.id }))
    .filter(Boolean);
}

/**
 * Saves a spot to a user's collection via Admin SDK.
 */
export async function saveSpotForUser(
  idToken: string,
  userId: string,
  spot: Establishment
): Promise<void> {
  if (!userId) {
    throw new Error('User is not authenticated.');
  }

  const { assertUser } = await import('@/lib/server-auth');
  await assertUser(idToken, userId);

  const sanitizedName = spot.name.replace(/[\\/\[\]*~]/g, '');
  const spotId = spot.placeId || sanitizedName;

  if (!spotId) {
    throw new Error('Cannot save a spot without a valid placeId or name.');
  }

  const db = await getAdminFirestore();
  const spotRef = db
    .collection(COLLECTIONS.USERS)
    .doc(userId)
    .collection(SUBCOLLECTIONS.SAVED_SPOTS)
    .doc(spotId);

  const sanitizedSpot = sanitizeForFirestore(spot);

  await spotRef.set(
    {
      ...sanitizedSpot,
      savedAt: FieldValue.serverTimestamp(),
    },
    { merge: true }
  );
}

/**
 * Deletes a saved spot from a user's collection via Admin SDK.
 */
export async function deleteSavedSpotForUser(
  idToken: string,
  userId: string,
  spotId: string
): Promise<void> {
  if (!userId) {
    throw new Error('User is not authenticated.');
  }

  const { assertUser } = await import('@/lib/server-auth');
  await assertUser(idToken, userId);

  if (!spotId) {
    throw new Error('A valid Spot ID is required to delete a spot.');
  }

  const db = await getAdminFirestore();
  const spotRef = db
    .collection(COLLECTIONS.USERS)
    .doc(userId)
    .collection(SUBCOLLECTIONS.SAVED_SPOTS)
    .doc(spotId);

  await spotRef.delete();
}

