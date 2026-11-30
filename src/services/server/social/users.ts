'use server';

import { getAdminFirestore } from '@/lib/firebase-server';
import { COLLECTIONS } from '@/lib/collections';
import { chunkArray } from '@/services/server/db-helpers';
import type { ProfileThemeSettings } from '@/shared/theme/profile-theme';

// =================================================================
// BATCH PROFILE LOOKUP HELPERS
// =================================================================

export interface UserProfileData {
  name?: string;
  username?: string;
  photoURL?: string;
  bannerURL?: string;
  bio?: string;
  location?: string;
  createdAt?: string;
  authTier?: number;
  walletBalance?: number;
  profileTheme?: Partial<ProfileThemeSettings>;
  isPrivate?: boolean;
  statusMessage?: string;
  statusUpdatedAt?: string;
  /** Day 38: Verified Creator flag. */
  isVerifiedCreator?: boolean;
  /** Day 40: Affiliate referral code. */
  referralCode?: string;
  /** Gamification: user's earned points. */
  reputation?: number;
  /** Gamification: unlocked badges. */
  badges?: string[];
  /** Push Notifications: stored FCM tokens. */
  fcmTokens?: string[];
}

export interface BusinessProfileData {
  name?: string;
  username?: string;
  authTier?: number;
  adCredits?: number;
  acceptsInAppPayments?: boolean;
}

/**
 * Batch-fetches user profiles by document ID.
 * Automatically chunks queries to stay within the Firestore `in` limit.
 */
export async function batchGetUsers(
  db: FirebaseFirestore.Firestore,
  userIds: string[]
): Promise<Map<string, UserProfileData>> {
  const map = new Map<string, UserProfileData>();
  if (userIds.length === 0) return map;

  const chunks = chunkArray(userIds);

  for (const chunk of chunks) {
    try {
      const snap = await db.collection(COLLECTIONS.USERS).where('__name__', 'in', chunk).get();
      snap.docs.forEach((doc) => {
        const d = doc.data();
        map.set(doc.id, {
          name: d.name || d.displayName || d.username,
          username: d.username,
          photoURL: d.photoURL,
          bannerURL: d.bannerURL,
          bio: d.bio,
          location: d.location,
          authTier: d.authTier || 0,
          createdAt: d.createdAt?.toDate?.()?.toISOString?.() || d.createdAt,
          profileTheme: d.profileTheme,
          isPrivate: d.isPrivate,
          statusMessage: d.statusMessage,
          statusUpdatedAt: d.statusUpdatedAt?.toDate?.()?.toISOString?.() || d.statusUpdatedAt,
          isVerifiedCreator: d.isVerifiedCreator || false,
          referralCode: d.referralCode,
          reputation: d.reputation || 0,
          badges: d.badges || [],
          fcmTokens: d.fcmTokens || [],
        });
      });
    } catch {
      // If users collection doesn't exist yet, just continue
    }
  }

  return map;
}

/**
 * Batch-fetches business profiles by document ID.
 * Automatically chunks queries to stay within the Firestore `in` limit.
 */
export async function batchGetBusinesses(
  db: FirebaseFirestore.Firestore,
  businessIds: string[]
): Promise<Map<string, BusinessProfileData>> {
  const map = new Map<string, BusinessProfileData>();
  if (businessIds.length === 0) return map;

  const chunks = chunkArray(businessIds);

  for (const chunk of chunks) {
    try {
      const snap = await db.collection(COLLECTIONS.BUSINESSES).where('__name__', 'in', chunk).get();
      snap.docs.forEach((doc) => {
        const d = doc.data();
        map.set(doc.id, {
          name: d.name,
          username: d.username,
          authTier: d.authTier || 0,
        });
      });
    } catch {
      // If businesses collection doesn't exist yet, just continue
    }
  }

  return map;
}

// =================================================================
// USER SEARCH
// =================================================================

export interface UserSearchResult {
  id: string;
  name: string;
  username?: string;
  photoURL?: string;
  authTier?: number;
}

/**
 * Search users by name or username.
 * Uses a Firestore range query on the 'username' field for prefix matching,
 * falling back to a broader search if needed.
 */
export async function searchUsers(query: string): Promise<UserSearchResult[]> {
  const db = await getAdminFirestore();
  if (!query || query.trim().length < 2) return [];

  const lowerQuery = query.toLowerCase().trim();
  const results: UserSearchResult[] = [];

  const exactQuery = query.trim();

  // Try prefix-based search on username field first
  try {
    const endAt = exactQuery + '\uf8ff';
    const usernameSnap = await db
      .collection(COLLECTIONS.USERS)
      .where('username', '>=', exactQuery)
      .where('username', '<=', endAt)
      .limit(20)
      .get();

    for (const doc of usernameSnap.docs) {
      const d = doc.data();
      results.push({
        id: doc.id,
        name: d.name || d.username || d.displayName || 'Unknown',
        username: d.username,
        photoURL: d.photoURL || undefined,
        authTier: d.authTier || 0,
      });
    }
  } catch {
    // Index may not exist, fall through
  }

  // If we don't have enough results, also search by display name and name
  if (results.length < 10) {
    try {
      const endAt = exactQuery + '\uf8ff';
      const nameSnap = await db
        .collection(COLLECTIONS.USERS)
        .where('name', '>=', exactQuery)
        .where('name', '<=', endAt)
        .limit(20)
        .get();

      const existingIds = new Set(results.map((r) => r.id));
      for (const doc of nameSnap.docs) {
        if (existingIds.has(doc.id)) continue;
        const d = doc.data();
        results.push({
          id: doc.id,
          name: d.name || d.username || d.displayName || 'Unknown',
          username: d.username,
          photoURL: d.photoURL || undefined,
          authTier: d.authTier || 0,
        });
      }
      
      const displayNameSnap = await db
        .collection(COLLECTIONS.USERS)
        .where('displayName', '>=', exactQuery)
        .where('displayName', '<=', endAt)
        .limit(20)
        .get();

      for (const doc of displayNameSnap.docs) {
        if (existingIds.has(doc.id)) continue;
        const d = doc.data();
        results.push({
          id: doc.id,
          name: d.name || d.username || d.displayName || 'Unknown',
          username: d.username,
          photoURL: d.photoURL || undefined,
          authTier: d.authTier || 0,
        });
      }
    } catch {
      // Index may not exist; fall back to broader search
    }
    
    if (results.length === 0) {
      const usersSnap = await db.collection(COLLECTIONS.USERS).limit(100).get();
      for (const doc of usersSnap.docs) {
        const d = doc.data();
        const name = (d.name || d.username || d.displayName || '').toLowerCase();
        const username = (d.username || '').toLowerCase();
        if (name.includes(lowerQuery) || username.includes(lowerQuery)) {
          results.push({
            id: doc.id,
            name: d.name || d.username || d.displayName || 'Unknown',
            username: d.username,
            photoURL: d.photoURL || undefined,
            authTier: d.authTier || 0,
          });
        }
      }
    }
  }


  return results.slice(0, 20);
}

