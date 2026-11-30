'use server';

import { getAdminFirestore } from '@/lib/firebase-server';
import { COLLECTIONS } from '@/lib/collections';
import { FieldValue } from 'firebase-admin/firestore';
import { serializeTimestamp } from '@/services/server/db-helpers';
import { checkSuspension, updateReliability } from './reliability';
import { recordVisit } from './regulars';
import { createNotification } from '@/services/server/social/notifications';
import type { Reservation } from '@/lib/types';

/**
 * Creates a reservation (user notifies a business to expect them).
 */
export async function createReservation(
  userId: string, userName: string, businessId: string, businessName: string,
  expectedArrivalAt: string, orderNote?: string,
  orderItems?: { menuItemId?: string; name: string; quantity: number; notes?: string }[]
): Promise<Reservation> {
  const db = await getAdminFirestore();
  const suspension = await checkSuspension(userId);
  if (suspension.isSuspended) {
    throw new Error(`Suspended from reservations until ${suspension.suspendedUntil ? new Date(suspension.suspendedUntil).toLocaleDateString() : 'further notice'}.`);
  }
  const businessSnap = await db.collection(COLLECTIONS.BUSINESSES).doc(businessId).get();
  if (!businessSnap.exists) throw new Error('Business not found.');
  const bizData = businessSnap.data()!;
  if (bizData.acceptsReservations === false) throw new Error('Business not accepting reservations.');
  const maxConcurrent = bizData.maxConcurrentReservations || 10;
  const activeSnap = await db.collection(COLLECTIONS.RESERVATIONS)
    .where('businessId', '==', businessId).where('status', 'in', ['pending', 'confirmed']).get();
  if (activeSnap.size >= maxConcurrent) throw new Error('Business at max capacity. Try later.');

  const ref = db.collection(COLLECTIONS.RESERVATIONS).doc();
  await ref.set({
    userId, userName: userName || 'Guest', businessId, businessName, expectedArrivalAt,
    orderNote: orderNote || null, orderItems: orderItems || null,
    status: 'pending', checkedInAt: null,
    createdAt: FieldValue.serverTimestamp(), updatedAt: FieldValue.serverTimestamp(),
  });
  if (bizData.ownerId) {
    createNotification(bizData.ownerId, 'reservation_reminder', userId, userName || 'Customer',
      `${userName} reserved at ${businessName}`, ref.id, 'reservation').catch(() => {});
  }
  return { id: ref.id, userId, userName, businessId, businessName, expectedArrivalAt,
    orderNote, orderItems, status: 'pending', createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() } as Reservation;
}

/** Business confirms a reservation. */
export async function confirmReservation(reservationId: string, businessId: string): Promise<void> {
  const db = await getAdminFirestore();
  const ref = db.collection(COLLECTIONS.RESERVATIONS).doc(reservationId);
  const snap = await ref.get();
  if (!snap.exists) throw new Error('Not found.');
  const data = snap.data()!;
  if (data.businessId !== businessId) throw new Error('Unauthorized.');
  if (data.status !== 'pending') throw new Error('Not pending.');
  await ref.update({ status: 'confirmed', updatedAt: FieldValue.serverTimestamp() });
  createNotification(data.userId, 'reservation_confirmed', businessId, data.businessName || 'Business',
    `Reservation at ${data.businessName} confirmed!`, reservationId, 'reservation').catch(() => {});
}

/** User checks in. Records visit for Regular tracking. */
export async function checkInReservation(reservationId: string, userId: string): Promise<void> {
  const db = await getAdminFirestore();
  const ref = db.collection(COLLECTIONS.RESERVATIONS).doc(reservationId);
  const snap = await ref.get();
  if (!snap.exists) throw new Error('Not found.');
  const data = snap.data()!;
  if (data.userId !== userId) throw new Error('Unauthorized.');
  if (data.status !== 'confirmed' && data.status !== 'pending') throw new Error('Cannot check in.');
  await ref.update({ status: 'checked_in', checkedInAt: new Date().toISOString(), updatedAt: FieldValue.serverTimestamp() });
  recordVisit(userId, data.businessId).catch(() => {});
  updateReliability(userId, 'completed').catch(() => {});
}

/** User cancels their reservation. */
export async function cancelReservation(reservationId: string, userId: string): Promise<void> {
  const db = await getAdminFirestore();
  const ref = db.collection(COLLECTIONS.RESERVATIONS).doc(reservationId);
  const snap = await ref.get();
  if (!snap.exists) throw new Error('Not found.');
  const data = snap.data()!;
  if (data.userId !== userId) throw new Error('Unauthorized.');
  if (data.status === 'checked_in' || data.status === 'no_show') throw new Error('Cannot cancel resolved reservation.');
  await ref.update({ status: 'cancelled', updatedAt: FieldValue.serverTimestamp() });
}

/** Business marks no-show. Triggers reliability update. */
export async function markNoShow(reservationId: string, businessId: string): Promise<void> {
  const db = await getAdminFirestore();
  const ref = db.collection(COLLECTIONS.RESERVATIONS).doc(reservationId);
  const snap = await ref.get();
  if (!snap.exists) throw new Error('Not found.');
  const data = snap.data()!;
  if (data.businessId !== businessId) throw new Error('Unauthorized.');
  if (data.status === 'checked_in' || data.status === 'cancelled') throw new Error('Already resolved.');
  await ref.update({ status: 'no_show', updatedAt: FieldValue.serverTimestamp() });
  updateReliability(data.userId, 'no_show').catch(() => {});
}

/** Gets user's reservations. */
export async function getUserReservations(userId: string, limit: number = 20): Promise<Reservation[]> {
  const db = await getAdminFirestore();
  const snap = await db.collection(COLLECTIONS.RESERVATIONS).where('userId', '==', userId)
    .orderBy('createdAt', 'desc').limit(limit).get();
  return snap.docs.map((doc) => {
    const d = doc.data();
    return { id: doc.id, userId: d.userId, userName: d.userName, businessId: d.businessId,
      businessName: d.businessName, expectedArrivalAt: d.expectedArrivalAt,
      orderNote: d.orderNote || undefined, orderItems: d.orderItems || undefined,
      status: d.status, checkedInAt: d.checkedInAt || undefined,
      createdAt: serializeTimestamp(d.createdAt), updatedAt: serializeTimestamp(d.updatedAt) } as Reservation;
  });
}

/** Gets business's reservations (for dashboard). */
export async function getBusinessReservations(businessId: string, statusFilter?: string, limit: number = 50): Promise<Reservation[]> {
  const db = await getAdminFirestore();
  let query = db.collection(COLLECTIONS.RESERVATIONS).where('businessId', '==', businessId) as FirebaseFirestore.Query;
  if (statusFilter && statusFilter !== 'all') query = query.where('status', '==', statusFilter);
  const snap = await query.orderBy('createdAt', 'desc').limit(limit).get();
  return snap.docs.map((doc) => {
    const d = doc.data();
    return { id: doc.id, userId: d.userId, userName: d.userName, businessId: d.businessId,
      businessName: d.businessName, expectedArrivalAt: d.expectedArrivalAt,
      orderNote: d.orderNote || undefined, orderItems: d.orderItems || undefined,
      status: d.status, checkedInAt: d.checkedInAt || undefined,
      createdAt: serializeTimestamp(d.createdAt), updatedAt: serializeTimestamp(d.updatedAt) } as Reservation;
  });
}

