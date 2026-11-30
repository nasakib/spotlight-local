'use server';

import { authedAction } from '@/lib/authed-action';
import {
  createReservation, confirmReservation, checkInReservation,
  cancelReservation, markNoShow, getUserReservations, getBusinessReservations,
} from '@/services/server/firestore/reservations';
import { getReliability } from '@/services/server/firestore/reliability';
import type { Reservation, UserReliability } from '@/lib/types';

export const createReservationAction = authedAction(
  async (
    userId: string, userName: string, businessId: string, businessName: string,
    expectedArrivalAt: string, orderNote?: string,
    orderItems?: { menuItemId?: string; name: string; quantity: number; notes?: string }[]
  ): Promise<{ reservation?: Reservation; error?: string }> => {
    try {
      const reservation = await createReservation(userId, userName, businessId, businessName, expectedArrivalAt, orderNote, orderItems);
      return JSON.parse(JSON.stringify({ reservation }));
    } catch (e: unknown) {
      return { error: e instanceof Error ? e.message : 'Failed to create reservation.' };
    }
  }
);

export const confirmReservationAction = authedAction(
  async (
    userId: string, reservationId: string, businessId: string
  ): Promise<{ success?: boolean; error?: string }> => {
    try { await confirmReservation(reservationId, businessId); return { success: true }; }
    catch (e: unknown) { return { error: e instanceof Error ? e.message : 'Failed.' }; }
  }
);

export const checkInReservationAction = authedAction(
  async (
    userId: string, reservationId: string
  ): Promise<{ success?: boolean; error?: string }> => {
    try { await checkInReservation(reservationId, userId); return { success: true }; }
    catch (e: unknown) { return { error: e instanceof Error ? e.message : 'Failed.' }; }
  }
);

export const cancelReservationAction = authedAction(
  async (
    userId: string, reservationId: string
  ): Promise<{ success?: boolean; error?: string }> => {
    try { await cancelReservation(reservationId, userId); return { success: true }; }
    catch (e: unknown) { return { error: e instanceof Error ? e.message : 'Failed.' }; }
  }
);

export const markNoShowAction = authedAction(
  async (
    userId: string, reservationId: string, businessId: string
  ): Promise<{ success?: boolean; error?: string }> => {
    try { await markNoShow(reservationId, businessId); return { success: true }; }
    catch (e: unknown) { return { error: e instanceof Error ? e.message : 'Failed.' }; }
  }
);

export async function getUserReservationsAction(
  userId: string, limit?: number
): Promise<{ reservations?: Reservation[]; error?: string }> {
  try {
    const reservations = await getUserReservations(userId, limit);
    return JSON.parse(JSON.stringify({ reservations }));
  } catch (e: unknown) { return { error: e instanceof Error ? e.message : 'Failed.' }; }
}

export async function getBusinessReservationsAction(
  businessId: string, statusFilter?: string, limit?: number
): Promise<{ reservations?: Reservation[]; error?: string }> {
  try {
    const reservations = await getBusinessReservations(businessId, statusFilter, limit);
    return JSON.parse(JSON.stringify({ reservations }));
  } catch (e: unknown) { return { error: e instanceof Error ? e.message : 'Failed.' }; }
}

export async function getReliabilityAction(
  userId: string
): Promise<{ reliability?: UserReliability; error?: string }> {
  try {
    const reliability = await getReliability(userId);
    return JSON.parse(JSON.stringify({ reliability }));
  } catch (e: unknown) { return { error: e instanceof Error ? e.message : 'Failed.' }; }
}

