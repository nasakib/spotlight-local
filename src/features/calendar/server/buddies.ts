'use server';

import { getAdminFirestore } from '@/lib/firebase-server';
import type { CalendarBuddy } from '../types';
import { getFollowers, getFollowing } from '@/services/server/social/connections';
import { batchGetUsers } from '@/services/server/social/users';

/**
 * Send a calendar buddy request. (Disabled in mutual connections model)
 */
export async function sendBuddyRequest(
  userId: string,
  buddyId: string,
  userName: string,
  userPhoto: string,
  buddyName: string,
  buddyPhoto: string
): Promise<void> {
  void userId;
  void buddyId;
  void userName;
  void userPhoto;
  void buddyName;
  void buddyPhoto;
  throw new Error('Buddy requests are now handled via mutual following.');
}

/**
 * Accept a calendar buddy request. (Disabled in mutual connections model)
 */
export async function acceptBuddyRequest(userId: string, buddyId: string): Promise<void> {
  void userId;
  void buddyId;
}

/**
 * Remove a calendar buddy. (Disabled in mutual connections model)
 */
export async function removeBuddy(userId: string, buddyId: string): Promise<void> {
  void userId;
  void buddyId;
  throw new Error('To remove a buddy, unfollow them.');
}

/**
 * Get all mutual connections (buddies) for a user.
 */
export async function getCalendarBuddies(userId: string): Promise<CalendarBuddy[]> {
  try {
    const [followers, following] = await Promise.all([
      getFollowers(userId, 'USER'),
      getFollowing(userId, 'USER')
    ]);

    // Find mutuals: users that I follow who also follow me
    const followingIds = new Set(following.map(f => f.followingId));
    const mutualIds = followers
      .filter(f => followingIds.has(f.followerId) && f.followerType === 'USER')
      .map(f => f.followerId);

    if (mutualIds.length === 0) return [];

    const db = await getAdminFirestore();
    const profiles = await batchGetUsers(db, mutualIds);

    const buddies: CalendarBuddy[] = [];
    for (const buddyId of mutualIds) {
      const profile = profiles.get(buddyId);
      if (profile) {
        buddies.push({
          buddyId,
          buddyName: profile.name || 'User',
          buddyPhoto: profile.photoURL || '',
          status: 'accepted',
          createdAt: new Date().toISOString()
        });
      }
    }

    return buddies;
  } catch (error) {
    console.error('Failed to get mutual calendar buddies:', error);
    return [];
  }
}

/**
 * Get pending incoming buddy requests. (Disabled in mutual connections model)
 */
export async function getPendingBuddyRequests(userId: string): Promise<CalendarBuddy[]> {
  void userId;
  return [];
}


