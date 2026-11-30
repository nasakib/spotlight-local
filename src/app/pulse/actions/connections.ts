'use server';

import { authedAction } from '@/lib/authed-action';
import {
  followActor,
  unfollowActor,
  getFollowers,
  getFollowing,
  isFollowing as isFollowingService,
  getSuggestedConnections,
} from '@/services/server/social';
import { getAdminFirestore } from '@/lib/firebase-server';
import { batchGetUsers } from '@/services/server/social/users';
import { assertActorAccess } from '@/lib/server-auth';
import type { SuggestedConnection } from '@/services/server/social';

export async function followAction(
  idToken: string,
  followerId: string,
  followerType: 'USER' | 'BUSINESS',
  followingId: string,
  followingType: 'USER' | 'BUSINESS'
) {
  try {
    await assertActorAccess(idToken, followerId, followerType);
    const result = await followActor(followerId, followerType, followingId, followingType);
    return { success: true, payerType: result.payerType, amount: result.amount };
  } catch (e: unknown) {
    return { error: e instanceof Error ? e.message : 'Failed to follow.' };
  }
}

export async function unfollowAction(
  idToken: string,
  followerId: string,
  followerType: 'USER' | 'BUSINESS',
  followingId: string,
  followingType: 'USER' | 'BUSINESS'
) {
  try {
    await assertActorAccess(idToken, followerId, followerType);
    await unfollowActor(followerId, followerType, followingId, followingType);
    return { success: true };
  } catch (e: unknown) {
    return { error: e instanceof Error ? e.message : 'Failed to unfollow.' };
  }
}

export async function getFollowersAction(actorId: string, actorType: 'USER' | 'BUSINESS') {
  try {
    const connections = await getFollowers(actorId, actorType);
    if (connections.length === 0) return { followers: [] };

    const followerIds = connections.map(c => c.followerId);
    const db = await getAdminFirestore();
    const profiles = await batchGetUsers(db, followerIds);

    const followers = connections.map(c => ({
      ...c,
      profile: profiles.get(c.followerId) || { name: 'Unknown User' }
    }));

    return JSON.parse(JSON.stringify({ followers }));
  } catch (e: unknown) {
    return { error: e instanceof Error ? e.message : 'Failed to get followers.' };
  }
}

export async function getFollowingAction(actorId: string, actorType: 'USER' | 'BUSINESS') {
  try {
    const connections = await getFollowing(actorId, actorType);
    if (connections.length === 0) return { following: [] };

    const followingIds = connections.map(c => c.followingId);
    const db = await getAdminFirestore();
    const profiles = await batchGetUsers(db, followingIds);

    const following = connections.map(c => ({
      ...c,
      profile: profiles.get(c.followingId) || { name: 'Unknown User' }
    }));

    return JSON.parse(JSON.stringify({ following }));
  } catch (e: unknown) {
    return { error: e instanceof Error ? e.message : 'Failed to get following.' };
  }
}

export async function isFollowingAction(
  followerId: string,
  followerType: 'USER' | 'BUSINESS',
  followingId: string,
  followingType: 'USER' | 'BUSINESS'
): Promise<{ isFollowing?: boolean; error?: string }> {
  try {
    const result = await isFollowingService(followerId, followerType, followingId, followingType);
    return { isFollowing: result };
  } catch (e: unknown) {
    return { error: e instanceof Error ? e.message : 'Failed to check follow status.' };
  }
}

export const getSuggestedConnectionsAction = authedAction(
  async (
    userId: string
  ): Promise<{ suggestions?: SuggestedConnection[]; error?: string }> => {
    try {
      const suggestions = await getSuggestedConnections(userId);
      return { suggestions };
    } catch (e: unknown) {
      return { error: e instanceof Error ? e.message : 'Failed to load suggested connections.' };
    }
  }
);


