'use server';

import {
  getNotifications,
  markNotificationAsRead,
  markAllNotificationsAsRead,
  getUnreadNotificationCount,
} from '@/services/server/social';
import type { NotificationData } from '@/services/server/social';
import { assertUser } from '@/lib/server-auth';

export async function getNotificationsAction(
  userId: string,
  limit: number = 30
): Promise<{ notifications?: NotificationData[]; error?: string }> {
  try {
    const notifications = await getNotifications(userId, limit);
    return JSON.parse(JSON.stringify({ notifications }));
  } catch (e: unknown) {
    return { error: e instanceof Error ? e.message : 'Failed to fetch notifications.' };
  }
}

export async function markNotificationAsReadAction(
  idToken: string,
  userId: string,
  notificationId: string
): Promise<{ success?: boolean; error?: string }> {
  try {
    await assertUser(idToken, userId);
    await markNotificationAsRead(userId, notificationId);
    return { success: true };
  } catch (e: unknown) {
    return { error: e instanceof Error ? e.message : 'Failed to mark notification as read.' };
  }
}

export async function markAllNotificationsAsReadAction(
  idToken: string,
  userId: string
): Promise<{ success?: boolean; error?: string }> {
  try {
    await assertUser(idToken, userId);
    await markAllNotificationsAsRead(userId);
    return { success: true };
  } catch (e: unknown) {
    return { error: e instanceof Error ? e.message : 'Failed to mark all as read.' };
  }
}

export async function getUnreadNotificationCountAction(
  userId: string
): Promise<{ count?: number; error?: string }> {
  try {
    const count = await getUnreadNotificationCount(userId);
    return { count };
  } catch (e: unknown) {
    return { error: e instanceof Error ? e.message : 'Failed to get unread count.' };
  }
}


