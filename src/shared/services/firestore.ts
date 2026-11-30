'use client';

import {
  collection,
  doc,
  setDoc,
  getDocs,
  deleteDoc,
  query,
  where,
  orderBy,
  addDoc,
  serverTimestamp,
  Firestore,
} from 'firebase/firestore';
import type { Establishment, Recommendation } from '@/lib/types';
import { COLLECTIONS, SUBCOLLECTIONS } from '@/lib/collections';
import { errorEmitter } from '@/shared/providers/firebase/error-emitter';
import { FirestorePermissionError } from '@/shared/providers/firebase/errors';
import { hasPublicIdentity } from '@/features/location-sharing/model';

// =================================================================
// HELPERS
// =================================================================

import { sanitizeForFirestore } from '@/shared/utils/firestore';

// =================================================================
// CLIENT-SIDE FIRESTORE FUNCTIONS
// =================================================================

/**
 * [CLIENT-SIDE] Saves a spot to a user's collection.
 */
export async function saveSpot(
  db: Firestore,
  userId: string,
  spot: Establishment
): Promise<void> {
  if (!userId) {
    throw new Error('User is not authenticated.');
  }

  const sanitizedName = spot.name.replace(/[\\/\[\]*~]/g, '');
  const spotId = spot.placeId || sanitizedName;

  if (!spotId) {
    throw new Error('Cannot save a spot without a valid placeId or name.');
  }
  const spotRef = doc(db, COLLECTIONS.USERS, userId, SUBCOLLECTIONS.SAVED_SPOTS, spotId);

  const sanitizedSpot = sanitizeForFirestore(spot);

  try {
    await setDoc(
      spotRef,
      {
        ...sanitizedSpot,
        savedAt: serverTimestamp(),
      },
      { merge: true }
    );
  } catch {
    const permissionError = new FirestorePermissionError({
      path: spotRef.path,
      operation: 'write',
      requestResourceData: sanitizedSpot,
    });
    errorEmitter.emit('permission-error', permissionError);
    throw permissionError;
  }
}

/**
 * [CLIENT-SIDE] Deletes a saved spot from a user's collection.
 */
export async function deleteSavedSpot(
  db: Firestore,
  userId: string,
  spotId: string
): Promise<void> {
  if (!userId) {
    throw new Error('User is not authenticated.');
  }
  if (!spotId) {
    throw new Error('A valid Spot ID is required to delete a spot.');
  }

  const spotRef = doc(db, COLLECTIONS.USERS, userId, SUBCOLLECTIONS.SAVED_SPOTS, spotId);
  try {
    await deleteDoc(spotRef);
  } catch {
    const permissionError = new FirestorePermissionError({
        path: spotRef.path,
        operation: 'delete',
    });
    errorEmitter.emit('permission-error', permissionError);
    throw permissionError;
  }
}

/**
 * [CLIENT-SIDE] Adds a tribe recommendation for a place.
 */
export async function addRecommendation(
  db: Firestore,
  recData: Omit<Recommendation, 'id' | 'createdAt'>
): Promise<void> {
  if (!recData.userId) {
    throw new Error('User must be authenticated.');
  }
  if (!recData.placeId) {
    throw new Error('A valid place ID is required.');
  }
  if (!hasPublicIdentity(recData.userName)) {
    throw new Error('Tribe reviews must stay linked to your profile identity. Update your profile name before posting.');
  }

  const sanitizedData = sanitizeForFirestore(recData);
  const recRef = collection(db, COLLECTIONS.RECOMMENDATIONS);
  try {
    await addDoc(recRef, {
      ...sanitizedData,
      createdAt: serverTimestamp(),
    });
  } catch {
    const permissionError = new FirestorePermissionError({
        path: recRef.path,
        operation: 'create',
        requestResourceData: sanitizedData,
    });
    errorEmitter.emit('permission-error', permissionError);
    throw permissionError;
  }
}

/**
 * [CLIENT-SIDE] Fetches all tribe recommendations for a given place.
 */
export async function getRecommendationsForPlace(
  db: Firestore,
  placeId: string
): Promise<Recommendation[]> {
  if (!placeId) return [];

  const q = query(
    collection(db, COLLECTIONS.RECOMMENDATIONS),
    where('placeId', '==', placeId),
    orderBy('createdAt', 'desc')
  );
  try {
    const querySnapshot = await getDocs(q);
    return querySnapshot.docs
      .map((doc) => {
        const data = doc.data();
        const createdAt = data.createdAt;
        if (createdAt?.toDate) {
          return {
            id: doc.id,
            ...data,
            createdAt: createdAt.toDate().toISOString(),
          } as Recommendation;
        }
        return { id: doc.id, ...data } as Recommendation;
      })
      .filter(Boolean);
  } catch {
    if (process.env.NODE_ENV !== 'production') {
      console.warn(
        'Unable to load tribe recommendations. This is usually caused by missing Firestore rules in local development.'
      );
    }
    return [];
  }
}

