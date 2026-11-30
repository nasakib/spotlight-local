import { onDocumentCreated } from 'firebase-functions/v2/firestore';
import { logger } from 'firebase-functions';
import { getFirestore } from 'firebase-admin/firestore';
import { sendPushNotification } from './sender';

export const onNearbyDeal = onDocumentCreated(
  {
    document: 'ad_campaigns/{campaignId}',
    region: 'us-central1',
  },
  async (event) => {
    const snap = event.data;
    if (!snap) return;

    const data = snap.data();
    if (data.tier !== 'local') return;

    // A real implementation would query users by geospatial proximity (e.g. Geohashes).
    // For this sprint, we'll notify users within the same city as a proxy.
    const city = data.targeting?.city || data.city;
    if (!city) return;

    const db = getFirestore();
    const localUsers = await db
      .collection('users')
      .where('city', '==', city)
      .limit(50)
      .get();

    if (localUsers.empty) return;

    logger.info(`Sending nearby deal notification to ${localUsers.size} users in ${city}`);
    
    const sendPromises = localUsers.docs.map((userDoc) => {
      // Don't send to the business owner
      if (userDoc.id === data.businessId) return Promise.resolve();

      return sendPushNotification(
        userDoc.id,
        'Nearby Deal!',
        `A new local deal was just posted: ${data.content}`,
        `/pulse`
      );
    });

    await Promise.allSettled(sendPromises);
  }
);
