'use server';

import { getAdminFirestore } from '@/lib/firebase-server';
import { sanitizeForFirestore } from '@/shared/utils/firestore';
import { COLLECTIONS } from '@/lib/collections';
import { serializeFirestoreValue, chunkArray } from '@/services/server/db-helpers';
import { FieldValue } from 'firebase-admin/firestore';
import type { FirebaseUser } from '@/lib/types';
import { FirebaseUserSchema } from '@/lib/types';
import type { DocumentData, QueryDocumentSnapshot } from 'firebase-admin/firestore';

// =================================================================
// HELPERS
// =================================================================

/**
 * Maps a Firestore document to a FirebaseUser object.
 */
const mapDocToFirebaseUser = (doc: QueryDocumentSnapshot<DocumentData>): FirebaseUser => {
  const data = doc.data();
  const validatedData = {
    uid: data.id,
    displayName: data.username,
    email: data.email,
    photoURL: data.photoURL || null,
  };
  return FirebaseUserSchema.parse(validatedData);
};

async function decryptFirebaseUserEmail(user: FirebaseUser): Promise<FirebaseUser> {
    if (user.email) {
        try {
            user.email = await decryptMessageContent(user.email);
        } catch {}
    }
    return user;
}

// =================================================================
// USER SEARCH (ADMIN SDK)
// =================================================================

/**
 * Searches for users by name using Firestore prefix queries.
 * Falls back to a broader scan when needed indexes are unavailable.
 */
export async function searchUsersByName(nameQuery: string): Promise<FirebaseUser[]> {
  const db = await getAdminFirestore();
  if (!nameQuery || typeof nameQuery !== 'string' || nameQuery.trim() === '') {
    return [];
  }

  const lowerCaseQuery = nameQuery.toLowerCase().trim();
  const endAt = lowerCaseQuery + '\uf8ff';

  try {
    const snap = await db.collection(COLLECTIONS.USERS)
      .where('username', '>=', lowerCaseQuery)
      .where('username', '<=', endAt)
      .limit(20)
      .get();

    if (snap.size > 0) {
      const users = snap.docs.map(mapDocToFirebaseUser);
      return Promise.all(users.map(decryptFirebaseUserEmail));
    }
  } catch {
    // Index may not exist yet; fall through to broader search.
  }

  // Fallback: prefix query on `displayName`.
  try {
    const snap = await db.collection(COLLECTIONS.USERS)
      .where('displayName', '>=', lowerCaseQuery)
      .where('displayName', '<=', endAt)
      .limit(20)
      .get();

    if (snap.size > 0) {
      const users = snap.docs.map(mapDocToFirebaseUser);
      return Promise.all(users.map(decryptFirebaseUserEmail));
    }
  } catch {
    // Fallback to in-memory filter if index is missing.
  }

  // Last resort: fetch a limited set and filter in memory.
  const querySnapshot = await db.collection(COLLECTIONS.USERS).limit(100).get();
  const users = querySnapshot.docs
    .map(mapDocToFirebaseUser)
    .filter((user) => user.displayName?.toLowerCase().includes(lowerCaseQuery));
  return Promise.all(users.map(decryptFirebaseUserEmail));
}

// =================================================================
// BATCH USER PROFILE LOOKUPS
// =================================================================

/**
 * Gets user profiles from the database.
 */
export async function getUserProfilesFromDb(userIds: string[]): Promise<FirebaseUser[]> {
  const db = await getAdminFirestore();
  if (!userIds || userIds.length === 0) {
    return [];
  }

  const chunks = chunkArray(userIds);

  const promises = chunks.map(async (chunk) => {
    const q = db.collection(COLLECTIONS.USERS).where('id', 'in', chunk);
    const querySnapshot = await q.get();
    const users = querySnapshot.docs.map(mapDocToFirebaseUser);
    return Promise.all(users.map(decryptFirebaseUserEmail));
  });

  const results = await Promise.all(promises);
  return results.flat();
}

// =================================================================
// SINGLE USER PROFILE
// =================================================================

/**
 * Gets a user profile from the database.
 */
export async function getUserProfile(userId: string): Promise<unknown | null> {
  const db = await getAdminFirestore();
  if (!userId) return null;
  const docRef = db.collection(COLLECTIONS.USERS).doc(userId);
  const docSnap = await docRef.get();
  if (!docSnap.exists) {
    return null;
  }
  const data = docSnap.data();
  if (data?.email && typeof data.email === 'string') {
      try {
          data.email = await decryptMessageContent(data.email);
      } catch {
          // Keep as is or handle error
      }
  }
  return serializeFirestoreValue(data);
}

import { encryptMessageContent, decryptMessageContent } from '@/shared/utils/message-crypto';
import { createHash } from 'crypto';

function hashValue(value: string): string {
  return createHash('sha256').update(value).digest('hex');
}

// =================================================================
// USER CREATION / UPDATE (moved from auth/server-actions.ts)
// =================================================================

interface UserCreationData {
  uid: string;
  displayName: string | null;
  email: string | null;
  photoURL: string | null;
  isAnonymous: boolean;
  emailVerified?: boolean;
}

interface UserProfileUpdate {
  username: string;
  email: string;
  emailHash?: string;
  reviewIds?: string[];
  searchIds?: string[];
  [key: string]: unknown;
}

/**
 * Creates or updates a user document on sign-in / sign-up.
 * Uses `sanitizeForFirestore` and `FieldValue.serverTimestamp()` for consistency
 * with the rest of the data layer.
 */
export async function createOrUpdateUser(user: UserCreationData): Promise<void> {
  const { uid, displayName, email, photoURL, isAnonymous, emailVerified } = user;

  if (isAnonymous) return;

  const db = await getAdminFirestore();
  const userRef = db.collection(COLLECTIONS.USERS).doc(uid);
  const docSnap = await userRef.get();

  const derivedUsername = (displayName || email?.split('@')[0] || 'user')
    .toLowerCase()
    .replace(/[^a-z0-9_]/g, '');

  const normalizedEmail = (email || '').toLowerCase();
  const emailHash = normalizedEmail ? hashValue(normalizedEmail) : undefined;
  const encryptedEmail = normalizedEmail ? await encryptMessageContent(normalizedEmail) : '';

  if (!docSnap.exists) {
    const newUserProfile = sanitizeForFirestore({
      id: uid,
      name: displayName || 'New User',
      displayName: displayName || 'New User',
      username: derivedUsername,
      email: encryptedEmail,
      emailHash,
      emailVerified: !!emailVerified,
      photoURL: photoURL || null,
      reviewIds: [],
      searchIds: [],
      walletBalance: 0,
      createdAt: FieldValue.serverTimestamp(),
    });
    await userRef.set(newUserProfile);
  } else {
    const existingData = docSnap.data();
    const newEmailToSave = email ? encryptedEmail : existingData?.email;
    const newEmailHash = email ? emailHash : existingData?.emailHash;
    const dataToUpdate: UserProfileUpdate = {
      name: displayName || existingData?.name || 'User',
      displayName: displayName || existingData?.displayName || 'User',
      username: existingData?.username || derivedUsername,
      email: newEmailToSave,
      emailHash: newEmailHash,
      emailVerified: typeof emailVerified === 'boolean' ? emailVerified : !!existingData?.emailVerified,
      photoURL: photoURL || existingData?.photoURL || null,
    };

    if (!existingData?.reviewIds) {
      dataToUpdate.reviewIds = [];
    }
    if (!existingData?.searchIds) {
      dataToUpdate.searchIds = [];
    }

    const sanitizedUpdate = sanitizeForFirestore(dataToUpdate);
    await userRef.update(sanitizedUpdate);
  }
}

