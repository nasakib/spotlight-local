'use server';

import { getAdminFirestore } from '@/lib/firebase-server';
import { COLLECTIONS } from '@/lib/collections';
import { withCache } from '@/lib/cache';
import { chunkArray } from '@/services/server/db-helpers';
import { batchGetUsers } from './users';

export interface SuggestedConnection {
  id: string;
  name: string;
  username?: string;
  photoURL?: string;
  mutualCount: number;
}

/**
 * Calculates the degrees of separation between two actors up to a maximum depth.
 * A returned value of 1 means they are directly connected (either A follows B or B follows A).
 * A returned value of 2 means they share a mutual connection.
 * A returned value of -1 means they are not connected within the max depth.
 */
export async function calculateDegreesOfSeparation(
  actorIdA: string,
  actorIdB: string,
  maxDepth: number = 3
): Promise<number> {
  // If same person
  if (actorIdA === actorIdB) return 0;

  // Connection edges rarely change, so a 1-hour cache is safe and
  // dramatically reduces Firestore reads on repeated profile views.
  // The cache key is direction-independent.
  const cacheKey = `degrees_${[actorIdA, actorIdB].sort().join('_')}_d${maxDepth}`;

  return withCache(cacheKey, 60 * 60 * 1000, async () => {
    const db = await getAdminFirestore();

    let currentLevel = new Set<string>([actorIdA]);
    const visited = new Set<string>([actorIdA]);
    let degree = 0;

    while (currentLevel.size > 0 && degree < maxDepth) {
      degree++;
      const nextLevel = new Set<string>();

      // Since Firestore 'in' queries are limited to 10 items, we chunk the queries
      const currentLevelArray = Array.from(currentLevel);
      
      for (let i = 0; i < currentLevelArray.length; i += 10) {
        const chunk = currentLevelArray.slice(i, i + 10);
        
        // Find actors the current chunk is following
        const followingQuery = db.collection(COLLECTIONS.CONNECTIONS)
          .where('followerId', 'in', chunk);
        
        // Find actors following the current chunk
        const followersQuery = db.collection(COLLECTIONS.CONNECTIONS)
          .where('followingId', 'in', chunk);

        const [followingSnap, followersSnap] = await Promise.all([
          followingQuery.get(),
          followersQuery.get()
        ]);

        const connections = [
          ...followingSnap.docs.map(doc => doc.data().followingId as string),
          ...followersSnap.docs.map(doc => doc.data().followerId as string)
        ];

        for (const connectedId of connections) {
          if (connectedId === actorIdB) {
            return degree; // Found the target
          }
          if (!visited.has(connectedId)) {
            visited.add(connectedId);
            nextLevel.add(connectedId);
          }
        }
      }

      currentLevel = nextLevel;
    }

    return -1; // Not found within maxDepth
  });
}

export async function getSuggestedConnections(
  userId: string,
  limit: number = 8
): Promise<SuggestedConnection[]> {
  if (!userId) return [];

  const cacheKey = `suggested_connections_${userId}_${limit}`;

  return withCache(cacheKey, 15 * 60 * 1000, async () => {
    const db = await getAdminFirestore();
    const [followingSnapshot, followerSnapshot] = await Promise.all([
      db.collection(COLLECTIONS.CONNECTIONS).where('followerId', '==', userId).get(),
      db.collection(COLLECTIONS.CONNECTIONS).where('followingId', '==', userId).get(),
    ]);

    const firstDegreeUserIds = new Set<string>();

    followingSnapshot.docs.forEach((doc) => {
      const data = doc.data();
      if (data.followingType === 'USER' && data.followingId) {
        firstDegreeUserIds.add(data.followingId as string);
      }
    });

    followerSnapshot.docs.forEach((doc) => {
      const data = doc.data();
      if (data.followerType === 'USER' && data.followerId) {
        firstDegreeUserIds.add(data.followerId as string);
      }
    });

    if (firstDegreeUserIds.size === 0) {
      return [];
    }

    const candidateMutuals = new Map<string, Set<string>>();

    for (const chunk of chunkArray(Array.from(firstDegreeUserIds))) {
      const [secondDegreeFollowingSnapshot, secondDegreeFollowerSnapshot] = await Promise.all([
        db.collection(COLLECTIONS.CONNECTIONS).where('followerId', 'in', chunk).get(),
        db.collection(COLLECTIONS.CONNECTIONS).where('followingId', 'in', chunk).get(),
      ]);

      secondDegreeFollowingSnapshot.docs.forEach((doc) => {
        const data = doc.data();
        const mutualUserId = data.followerId as string;
        const candidateId = data.followingType === 'USER' ? (data.followingId as string) : undefined;

        if (!candidateId || candidateId === userId || firstDegreeUserIds.has(candidateId)) {
          return;
        }

        const mutuals = candidateMutuals.get(candidateId) ?? new Set<string>();
        mutuals.add(mutualUserId);
        candidateMutuals.set(candidateId, mutuals);
      });

      secondDegreeFollowerSnapshot.docs.forEach((doc) => {
        const data = doc.data();
        const mutualUserId = data.followingId as string;
        const candidateId = data.followerType === 'USER' ? (data.followerId as string) : undefined;

        if (!candidateId || candidateId === userId || firstDegreeUserIds.has(candidateId)) {
          return;
        }

        const mutuals = candidateMutuals.get(candidateId) ?? new Set<string>();
        mutuals.add(mutualUserId);
        candidateMutuals.set(candidateId, mutuals);
      });
    }

    if (candidateMutuals.size === 0) {
      return [];
    }

    const profiles = await batchGetUsers(db, Array.from(candidateMutuals.keys()));
    const suggestions: SuggestedConnection[] = [];

    for (const [candidateId, mutuals] of candidateMutuals.entries()) {
      const profile = profiles.get(candidateId);
      if (!profile || profile.isPrivate) {
        continue;
      }

      suggestions.push({
        id: candidateId,
        name: profile.name || profile.username || 'Neighbor',
        username: profile.username,
        photoURL: profile.photoURL,
        mutualCount: mutuals.size,
      });
    }

    return suggestions
      .sort((left, right) => right.mutualCount - left.mutualCount || left.name.localeCompare(right.name))
      .slice(0, limit);
  });
}

