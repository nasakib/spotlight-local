'use server';

import { getAdminFirestore } from '@/lib/firebase-server';
import { COLLECTIONS, SUBCOLLECTIONS } from '@/lib/collections';
import { FieldValue } from 'firebase-admin/firestore';
import { serializeTimestamp } from '@/services/server/db-helpers';

// =================================================================
// NOTIFICATION TYPES
// =================================================================

export type NotificationType =
  | 'like'
  | 'comment'
  | 'repost'
  | 'follow'
  | 'mention'
  | 'proximity'
  | 'regular_promo'
  | 'reservation_confirmed'
  | 'reservation_reminder'
  | 'regular_earned'
  | 'calendar_event'
  | 'plan_ready'
  | 'purchase_receipt'
  | 'demand_spike';

export interface NotificationData {
  id: string;
  recipientId: string;
  type: NotificationType;
  actorId: string;
  actorName: string;
  actorImage?: string;
  referenceId?: string;
  referenceType?: 'post' | 'business' | 'reservation' | 'transaction' | 'user';
  message: string;
  read: boolean;
  createdAt: string;
}

// =================================================================
// CREATE NOTIFICATION
// =================================================================

/**
 * Creates a notification for a user. Stored as a subcollection under the user.
 * Silently skips if the recipient is the same as the actor (no self-notifications).
 */
export async function createNotification(
  recipientId: string,
  type: NotificationType,
  actorId: string,
  actorName: string,
  message: string,
  referenceId?: string,
  referenceType?: 'post' | 'business' | 'reservation' | 'transaction' | 'user',
  actorImage?: string
): Promise<void> {
  // Don't notify yourself
  if (recipientId === actorId) return;

  const db = await getAdminFirestore();

  try {
    const notifRef = db
      .collection(COLLECTIONS.USERS)
      .doc(recipientId)
      .collection(SUBCOLLECTIONS.NOTIFICATIONS)
      .doc();

    await notifRef.set({
      type,
      actorId,
      actorName,
      actorImage: actorImage || null,
      referenceId: referenceId || null,
      referenceType: referenceType || null,
      message,
      read: false,
      createdAt: FieldValue.serverTimestamp(),
    });

    // Fetch user to check for FCM tokens
    const userDoc = await db.collection(COLLECTIONS.USERS).doc(recipientId).get();
    const userData = userDoc.data();
    if (userData && userData.fcmTokens && Array.isArray(userData.fcmTokens) && userData.fcmTokens.length > 0) {
      const { getMessaging } = await import('firebase-admin/messaging');
      
      const payload = {
        notification: {
          title: 'Spotlight Local',
          body: message,
          image: actorImage || undefined,
        },
        data: {
          click_action: '/', // Can be customized based on referenceType later
          referenceId: referenceId || '',
          type: type || '',
        },
      };

      // Send to all tokens
      const messaging = getMessaging();
      const response = await messaging.sendEachForMulticast({
        tokens: userData.fcmTokens,
        notification: payload.notification,
        data: payload.data,
      });
      
      // Cleanup stale tokens
      if (response.failureCount > 0) {
        const failedTokens: string[] = [];
        response.responses.forEach((resp, idx) => {
          if (!resp.success) {
            failedTokens.push(userData.fcmTokens[idx]);
          }
        });
        if (failedTokens.length > 0) {
          await db.collection(COLLECTIONS.USERS).doc(recipientId).update({
            fcmTokens: FieldValue.arrayRemove(...failedTokens)
          }).catch(console.error);
        }
      }
    }
  } catch (error) {
    // Notifications are non-critical — log but don't throw
    console.error(`[Notifications] Failed to create notification for ${recipientId}:`, error);
  }
}

// =================================================================
// READ NOTIFICATIONS
// =================================================================

/**
 * Fetches a user's notifications, most recent first.
 */
export async function getNotifications(
  userId: string,
  limit: number = 30
): Promise<NotificationData[]> {
  const db = await getAdminFirestore();

  try {
    const snap = await db
      .collection(COLLECTIONS.USERS)
      .doc(userId)
      .collection(SUBCOLLECTIONS.NOTIFICATIONS)
      .orderBy('createdAt', 'desc')
      .limit(limit)
      .get();

    return snap.docs.map((doc) => {
      const d = doc.data();
      return {
        id: doc.id,
        recipientId: userId,
        type: d.type as NotificationType,
        actorId: d.actorId || '',
        actorName: d.actorName || 'Someone',
        actorImage: d.actorImage || undefined,
        referenceId: d.referenceId || undefined,
        referenceType: d.referenceType || undefined,
        message: d.message || '',
        read: d.read || false,
        createdAt: serializeTimestamp(d.createdAt) || new Date().toISOString(),
      } as NotificationData;
    });
  } catch (error) {
    console.error(`[Notifications] Failed to fetch for ${userId}:`, error);
    return [];
  }
}

// =================================================================
// MARK AS READ
// =================================================================

/**
 * Marks a single notification as read.
 */
export async function markNotificationAsRead(
  userId: string,
  notificationId: string
): Promise<void> {
  const db = await getAdminFirestore();

  await db
    .collection(COLLECTIONS.USERS)
    .doc(userId)
    .collection(SUBCOLLECTIONS.NOTIFICATIONS)
    .doc(notificationId)
    .update({ read: true });
}

/**
 * Marks all notifications as read for a user.
 */
export async function markAllNotificationsAsRead(userId: string): Promise<void> {
  const db = await getAdminFirestore();

  const snap = await db
    .collection(COLLECTIONS.USERS)
    .doc(userId)
    .collection(SUBCOLLECTIONS.NOTIFICATIONS)
    .where('read', '==', false)
    .get();

  if (snap.empty) return;

  const batch = db.batch();
  snap.docs.forEach((doc) => {
    batch.update(doc.ref, { read: true });
  });
  await batch.commit();
}

// =================================================================
// UNREAD COUNT
// =================================================================

/**
 * Gets the count of unread notifications for a user.
 */
export async function getUnreadNotificationCount(userId: string): Promise<number> {
  const db = await getAdminFirestore();

  try {
    const snap = await db
      .collection(COLLECTIONS.USERS)
      .doc(userId)
      .collection(SUBCOLLECTIONS.NOTIFICATIONS)
      .where('read', '==', false)
      .count()
      .get();

    return snap.data().count;
  } catch {
    return 0;
  }
}

