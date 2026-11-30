import { getMessaging } from 'firebase-admin/messaging';
import { getFirestore } from 'firebase-admin/firestore';
import { logger } from 'firebase-functions';

/**
 * Helper to send a push notification to a specific user.
 */
export async function sendPushNotification(
  userId: string,
  title: string,
  body: string,
  link?: string
) {
  const db = getFirestore();
  const tokensSnap = await db
    .collection('users')
    .doc(userId)
    .collection('fcm_tokens')
    .get();

  if (tokensSnap.empty) {
    logger.info(`No FCM tokens for user ${userId}`);
    return;
  }

  const tokens = tokensSnap.docs.map(doc => doc.id);
  
  const message = {
    notification: {
      title,
      body,
    },
    webpush: {
      fcmOptions: {
        link: link || '/',
      },
    },
    tokens,
  };

  try {
    const response = await getMessaging().sendEachForMulticast(message);
    if (response.failureCount > 0) {
      const failedTokens: string[] = [];
      response.responses.forEach((resp, idx) => {
        if (!resp.success) {
          failedTokens.push(tokens[idx]);
          // Clean up invalid tokens
          if (
            resp.error?.code === 'messaging/invalid-registration-token' ||
            resp.error?.code === 'messaging/registration-token-not-registered'
          ) {
            tokensSnap.docs[idx].ref.delete().catch(() => {});
          }
        }
      });
      logger.warn(`Failed to send to ${response.failureCount} tokens`, failedTokens);
    }
  } catch (err) {
    logger.error('Error sending push notification', err);
  }
}
