'use server';

import { getAdminFirestore } from '@/lib/firebase-server';
import { COLLECTIONS } from '@/lib/collections';
import { FieldValue } from 'firebase-admin/firestore';
import { sanitizeForFirestore } from '@/shared/utils/firestore';
import type { CustomEvent } from '../types';

const EVENTS_SUB = 'custom_events';

/**
 * Add a custom event to a user's calendar.
 */
export async function addCustomEvent(
  userId: string,
  event: Omit<CustomEvent, 'id' | 'createdAt'>
): Promise<string> {
  const db = await getAdminFirestore();

  const data = sanitizeForFirestore({
    ...event,
    createdAt: FieldValue.serverTimestamp(),
  });

  const ref = await db
    .collection(COLLECTIONS.USERS).doc(userId)
    .collection(EVENTS_SUB)
    .add(data);

  return ref.id;
}

/**
 * Delete a custom event from a user's calendar.
 */
export async function deleteCustomEvent(userId: string, eventId: string): Promise<void> {
  const db = await getAdminFirestore();
  await db
    .collection(COLLECTIONS.USERS).doc(userId)
    .collection(EVENTS_SUB)
    .doc(eventId)
    .delete();
}

/**
 * Get all custom events for a user.
 */
export async function getUserCustomEvents(userId: string): Promise<CustomEvent[]> {
  const db = await getAdminFirestore();
  const snap = await db
    .collection(COLLECTIONS.USERS).doc(userId)
    .collection(EVENTS_SUB)
    .orderBy('date', 'asc')
    .limit(50)
    .get();

  return snap.docs.map(doc => {
    const d = doc.data();
    return {
      id: doc.id,
      title: d.title || 'Untitled Event',
      description: d.description || '',
      date: d.date,
      endDate: d.endDate,
      location: d.location,
      venue: d.venue,
      ticketUrl: d.ticketUrl,
      visibility: d.visibility || 'private',
      linkedEventId: typeof d.linkedEventId === 'string' ? d.linkedEventId : undefined,
      createdAt: d.createdAt?.toDate?.()?.toISOString() || new Date().toISOString(),
    };
  });
}

/**
 * Get only public custom events for a user (used when fetching buddy events).
 */
export async function getUserPublicCustomEvents(userId: string): Promise<CustomEvent[]> {
  const db = await getAdminFirestore();
  const snap = await db
    .collection(COLLECTIONS.USERS).doc(userId)
    .collection(EVENTS_SUB)
    .where('visibility', '==', 'public')
    .orderBy('date', 'asc')
    .limit(30)
    .get();

  return snap.docs.map(doc => {
    const d = doc.data();
    return {
      id: doc.id,
      title: d.title || 'Untitled Event',
      description: d.description || '',
      date: d.date,
      endDate: d.endDate,
      location: d.location,
      venue: d.venue,
      ticketUrl: d.ticketUrl,
      visibility: 'public',
      linkedEventId: typeof d.linkedEventId === 'string' ? d.linkedEventId : undefined,
      createdAt: d.createdAt?.toDate?.()?.toISOString() || new Date().toISOString(),
    };
  });
}

