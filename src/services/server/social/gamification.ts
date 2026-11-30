import { getAdminFirestore } from '@/lib/firebase-server';
import { COLLECTIONS } from '@/lib/collections';
import { FieldValue } from 'firebase-admin/firestore';
import { createNotification } from './notifications';

export const REPUTATION_THRESHOLDS = {
  TRENDSETTER: 50,
  LOCAL_LEGEND: 250,
  MAYOR: 1000,
};

export const BADGE_LABELS: Record<string, string> = {
  TRENDSETTER: 'Trendsetter',
  LOCAL_LEGEND: 'Local Legend',
  MAYOR: 'Mayor',
};

/**
 * Awards reputation points to a user and handles badge unlocks.
 */
export async function awardReputation(
  userId: string,
  points: number
): Promise<void> {
  const db = await getAdminFirestore();
  const userRef = db.collection(COLLECTIONS.USERS).doc(userId);

  try {
    await db.runTransaction(async (transaction) => {
      const userDoc = await transaction.get(userRef);
      if (!userDoc.exists) return;

      const userData = userDoc.data()!;
      const currentRep = userData.reputation || 0;
      const currentBadges = userData.badges || [];
      const newRep = currentRep + points;

      const updates: Record<string, unknown> = {
        reputation: FieldValue.increment(points),
      };

      const newBadges: string[] = [];

      // Check for badge unlocks
      if (newRep >= REPUTATION_THRESHOLDS.TRENDSETTER && !currentBadges.includes('TRENDSETTER')) {
        updates.badges = FieldValue.arrayUnion('TRENDSETTER');
        newBadges.push('TRENDSETTER');
      }
      if (newRep >= REPUTATION_THRESHOLDS.LOCAL_LEGEND && !currentBadges.includes('LOCAL_LEGEND')) {
        updates.badges = FieldValue.arrayUnion('LOCAL_LEGEND');
        newBadges.push('LOCAL_LEGEND');
      }
      if (newRep >= REPUTATION_THRESHOLDS.MAYOR && !currentBadges.includes('MAYOR')) {
        updates.badges = FieldValue.arrayUnion('MAYOR');
        newBadges.push('MAYOR');
      }

      transaction.update(userRef, updates);

      // Trigger notifications for new badges AFTER transaction
      if (newBadges.length > 0) {
        // Run asynchronously outside transaction
        Promise.resolve().then(() => {
          newBadges.forEach((badge) => {
            createNotification(
              userId,
              'regular_earned',
              'system',
              'Spotlight',
              `You unlocked the ${BADGE_LABELS[badge]} badge!`,
              undefined,
              undefined,
              'https://api.dicebear.com/7.x/bottts/svg?seed=spotlight'
            );
          });
        });
      }
    });
  } catch (error) {
    console.error(`[Gamification] Failed to award reputation to ${userId}:`, error);
  }
}

