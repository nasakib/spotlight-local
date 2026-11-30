import { onDocumentWritten } from 'firebase-functions/v2/firestore';
import { logger } from 'firebase-functions';
import { getFirestore, FieldValue } from 'firebase-admin/firestore';
import { sendPushNotification } from './sender';

/**
 * Day 27: Proximity Push Notifications.
 *
 * Triggers when a user's location document updates.
 * If the user's geohash overlaps with an active ad campaign or a saved spot,
 * sends a localized FCM push notification.
 *
 * Enforces a 24-hour cooldown per user to prevent spam.
 */
export const onLocationUpdate = onDocumentWritten(
  {
    document: 'user_locations/{userId}',
    region: 'us-central1',
    memory: '256MiB',
  },
  async (event) => {
    const after = event.data?.after?.data();
    if (!after) return;

    const userId = event.params.userId;
    const userGeohash: string = after.geohash || '';
    if (!userGeohash || userGeohash.length < 4) return;

    // Check locationMode — respect privacy
    if (after.locationMode === 'hidden') return;

    const db = getFirestore();

    // ── 24-hour cooldown check ──
    const cooldownRef = db.collection('proximity_cooldowns').doc(userId);
    const cooldownSnap = await cooldownRef.get();
    if (cooldownSnap.exists) {
      const lastSent = cooldownSnap.data()?.lastNotifiedAt?.toDate?.();
      if (lastSent && Date.now() - lastSent.getTime() < 24 * 60 * 60 * 1000) {
        logger.info(`[ProximityPush] Cooldown active for user ${userId}`);
        return;
      }
    }

    // ── Check for overlapping ad campaigns ──
    const geohashPrefix = userGeohash.substring(0, 4);

    const activeAdsSnap = await db.collection('ad_campaigns')
      .where('status', '==', 'active')
      .where('geohash', '>=', geohashPrefix)
      .where('geohash', '<=', geohashPrefix + '\uf8ff')
      .limit(3)
      .get();

    if (!activeAdsSnap.empty) {
      const topAd = activeAdsSnap.docs[0].data();
      const businessName = topAd.businessName || 'a local business';

      await sendPushNotification(
        userId,
        '📍 Nearby Deal',
        `${businessName} has a promotion near you!`,
        '/pulse'
      );

      await cooldownRef.set({
        lastNotifiedAt: FieldValue.serverTimestamp(),
        triggeredBy: 'ad_campaign',
        adId: activeAdsSnap.docs[0].id,
      });

      logger.info(`[ProximityPush] Sent ad notification to ${userId}`);
      return;
    }

    // ── Check for nearby saved spots ──
    const savedSpotsSnap = await db.collection('saved_spots')
      .where('userId', '==', userId)
      .where('geohash', '>=', geohashPrefix)
      .where('geohash', '<=', geohashPrefix + '\uf8ff')
      .limit(1)
      .get();

    if (!savedSpotsSnap.empty) {
      const spot = savedSpotsSnap.docs[0].data();
      await sendPushNotification(
        userId,
        '⭐ Near a Saved Spot',
        `You're near ${spot.name || 'one of your saved spots'}!`,
        '/saved'
      );

      await cooldownRef.set({
        lastNotifiedAt: FieldValue.serverTimestamp(),
        triggeredBy: 'saved_spot',
        spotId: savedSpotsSnap.docs[0].id,
      });

      logger.info(`[ProximityPush] Sent saved spot notification to ${userId}`);
    }
  }
);
