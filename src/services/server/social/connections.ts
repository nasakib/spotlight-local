'use server';

import { getAdminFirestore } from '@/lib/firebase-server';
import { sanitizeForFirestore } from '@/shared/utils/firestore';
import { COLLECTIONS } from '@/lib/collections';
import { serializeTimestamp, hashToNumericId } from '@/services/server/db-helpers';
import { FieldValue } from 'firebase-admin/firestore';
import { batchGetUsers } from './users';
import { createNotification } from './notifications';
import { applyConnectionEconomicsInTransaction } from './economics';
import type { Connection } from '@/lib/types';

// =================================================================
// FOLLOW / UNFOLLOW
// =================================================================

/**
 * Follow a user or business.
 */
export async function followActor(
  followerId: string,
  followerType: 'USER' | 'BUSINESS',
  followingId: string,
  followingType: 'USER' | 'BUSINESS'
) {
  const db = await getAdminFirestore();
  if (!followerId || !followingId) throw new Error('Both follower and following IDs are required.');
  if (followerId === followingId && followerType === followingType) {
    throw new Error('You cannot follow yourself.');
  }

  const connectionId = `${followerType}_${followerId}_${followingType}_${followingId}`;
  const connectionRef = db.collection(COLLECTIONS.CONNECTIONS).doc(connectionId);
  const followerRef = db.collection(followerType === 'BUSINESS' ? COLLECTIONS.BUSINESSES : COLLECTIONS.USERS).doc(followerId);
  const followingRef = db.collection(followingType === 'BUSINESS' ? COLLECTIONS.BUSINESSES : COLLECTIONS.USERS).doc(followingId);

  const transactionResult = await db.runTransaction(async (transaction) => {
    const [existing, followerSnap, followingSnap] = await Promise.all([
      transaction.get(connectionRef),
      transaction.get(followerRef),
      transaction.get(followingRef),
    ]);

    if (existing.exists) {
      throw new Error('Already following this account.');
    }

    if (!followerSnap.exists || !followingSnap.exists) {
      throw new Error('One or both actors not found.');
    }

    const economicsResult = await applyConnectionEconomicsInTransaction({
      db,
      transaction,
      connectionId,
      followerId,
      followerType,
      followingId,
      followingType,
      followerRef,
      followingRef,
      followerData: followerSnap.data()!,
      followingData: followingSnap.data()!,
    });

    transaction.set(connectionRef, sanitizeForFirestore({
      followerId,
      followerType,
      followingId,
      followingType,
      createdAt: FieldValue.serverTimestamp(),
    }));

    return economicsResult;
  });

  // Fire notification (non-blocking)
  const db2 = await getAdminFirestore();
  const userProfiles = await batchGetUsers(db2, [followerId]);
  const actorName = userProfiles.get(followerId)?.name || 'Someone';
  createNotification(
    followingId, 'follow', followerId, actorName,
    `${actorName} started following you`,
    followerId, 'user',
    userProfiles.get(followerId)?.photoURL
  ).catch(() => {});

  return transactionResult;
}

/**
 * Unfollow a user or business.
 */
export async function unfollowActor(
  followerId: string,
  followerType: 'USER' | 'BUSINESS',
  followingId: string,
  followingType: 'USER' | 'BUSINESS'
) {
  const db = await getAdminFirestore();
  const connectionId = `${followerType}_${followerId}_${followingType}_${followingId}`;
  const connectionRef = db.collection(COLLECTIONS.CONNECTIONS).doc(connectionId);
  await connectionRef.delete();
}

// =================================================================
// QUERY FOLLOWERS / FOLLOWING
// =================================================================

/**
 * Get followers of an actor.
 */
export async function getFollowers(
  actorId: string,
  actorType: 'USER' | 'BUSINESS'
): Promise<Connection[]> {
  const db = await getAdminFirestore();
  const q = db.collection(COLLECTIONS.CONNECTIONS)
    .where('followingId', '==', actorId)
    .where('followingType', '==', actorType);

  const snap = await q.get();
  return snap.docs.map((doc) => {
    const d = doc.data();
    return {
      id: hashToNumericId(doc.id),
      followerId: d.followerId,
      followerType: d.followerType,
      followingId: d.followingId,
      followingType: d.followingType,
      createdAt: serializeTimestamp(d.createdAt),
    } as Connection;
  });
}

/**
 * Get actors that an actor is following.
 */
export async function getFollowing(
  actorId: string,
  actorType: 'USER' | 'BUSINESS'
): Promise<Connection[]> {
  const db = await getAdminFirestore();
  const q = db.collection(COLLECTIONS.CONNECTIONS)
    .where('followerId', '==', actorId)
    .where('followerType', '==', actorType);

  const snap = await q.get();
  return snap.docs.map((doc) => {
    const d = doc.data();
    return {
      id: hashToNumericId(doc.id),
      followerId: d.followerId,
      followerType: d.followerType,
      followingId: d.followingId,
      followingType: d.followingType,
      createdAt: serializeTimestamp(d.createdAt),
    } as Connection;
  });
}

/**
 * Check if one actor follows another.
 */
export async function isFollowing(
  followerId: string,
  followerType: 'USER' | 'BUSINESS',
  followingId: string,
  followingType: 'USER' | 'BUSINESS'
): Promise<boolean> {
  const db = await getAdminFirestore();
  const connectionId = `${followerType}_${followerId}_${followingType}_${followingId}`;
  const snap = await db.collection(COLLECTIONS.CONNECTIONS).doc(connectionId).get();
  return snap.exists;
}

