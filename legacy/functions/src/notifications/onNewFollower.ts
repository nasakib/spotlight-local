import { onDocumentCreated } from 'firebase-functions/v2/firestore';
import { logger } from 'firebase-functions';
import { getFirestore } from 'firebase-admin/firestore';
import { sendPushNotification } from './sender';

export const onNewFollower = onDocumentCreated(
  {
    document: 'connections/{connectionId}',
    region: 'us-central1',
  },
  async (event) => {
    const snap = event.data;
    if (!snap) return;

    const data = snap.data();
    const { followerId, followingId, followingType } = data;

    // Only notify if following a USER
    if (followingType !== 'USER') return;

    // Fetch follower name
    const db = getFirestore();
    const followerDoc = await db.collection('users').doc(followerId).get();
    const followerName = followerDoc.exists ? followerDoc.data()?.name || 'Someone' : 'Someone';

    logger.info(`Sending new follower notification to ${followingId}`);
    
    await sendPushNotification(
      followingId,
      'New Follower',
      `${followerName} started following you.`,
      `/users/${followerId}`
    );
  }
);
