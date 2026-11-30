'use server';

import { getAdminFirestore } from '@/lib/firebase-server';
import { COLLECTIONS } from '@/lib/collections';
import { FieldValue } from 'firebase-admin/firestore';
import { serializeTimestamp } from '@/services/server/db-helpers';
import type { UserReliability } from '@/lib/types';

// =================================================================
// CONSTANTS
// =================================================================

/** Number of no-shows in rolling window that triggers suspension */
const NO_SHOW_SUSPENSION_THRESHOLD = 3;

/** Rolling window for no-show counting (30 days in ms) */
const NO_SHOW_WINDOW_MS = 30 * 24 * 60 * 60 * 1000;

/** Suspension duration (30 days in ms) */
const SUSPENSION_DURATION_MS = 30 * 24 * 60 * 60 * 1000;

// =================================================================
// GET RELIABILITY
// =================================================================

/**
 * Gets the reliability record for a user. Returns a default if none exists.
 */
export async function getReliability(userId: string): Promise<UserReliability> {
  const db = await getAdminFirestore();

  const snap = await db
    .collection(COLLECTIONS.USER_RELIABILITY)
    .doc(userId)
    .get();

  if (!snap.exists) {
    return {
      userId,
      totalReservations: 0,
      completedReservations: 0,
      noShowCount: 0,
      noShowDates: [],
      noShowRate: 0,
      isSuspended: false,
      updatedAt: new Date().toISOString(),
    };
  }

  const d = snap.data()!;
  return {
    userId: d.userId,
    totalReservations: d.totalReservations || 0,
    completedReservations: d.completedReservations || 0,
    noShowCount: d.noShowCount || 0,
    noShowDates: d.noShowDates || [],
    noShowRate: d.noShowRate || 0,
    isSuspended: d.isSuspended || false,
    suspendedUntil: d.suspendedUntil || undefined,
    updatedAt: serializeTimestamp(d.updatedAt) || new Date().toISOString(),
  } as UserReliability;
}

// =================================================================
// UPDATE RELIABILITY
// =================================================================

/**
 * Updates a user's reliability after a reservation outcome.
 * @param userId - The user's ID
 * @param outcome - 'completed' or 'no_show'
 */
export async function updateReliability(
  userId: string,
  outcome: 'completed' | 'no_show'
): Promise<UserReliability> {
  const db = await getAdminFirestore();
  const reliabilityRef = db.collection(COLLECTIONS.USER_RELIABILITY).doc(userId);

  return await db.runTransaction(async (transaction) => {
    const snap = await transaction.get(reliabilityRef);
    const now = new Date();
    const nowISO = now.toISOString();
    const cutoff = new Date(now.getTime() - NO_SHOW_WINDOW_MS).toISOString();

    let data: Record<string, unknown> = {};
    if (snap.exists) {
      data = snap.data() || {};
    }

    const totalReservations = ((data.totalReservations as number) || 0) + 1;
    let completedReservations = (data.completedReservations as number) || 0;
    const noShowDates = ((data.noShowDates as string[]) || []).filter(
      (d: string) => d >= cutoff
    );

    if (outcome === 'completed') {
      completedReservations += 1;
    } else {
      noShowDates.push(nowISO);
    }

    const noShowCount = noShowDates.length;
    const noShowRate = totalReservations > 0 ? noShowCount / totalReservations : 0;

    // Suspension check: 3+ no-shows in rolling 30-day window
    let isSuspended = false;
    let suspendedUntil: string | null = null;

    if (noShowCount >= NO_SHOW_SUSPENSION_THRESHOLD) {
      isSuspended = true;
      suspendedUntil = new Date(
        now.getTime() + SUSPENSION_DURATION_MS
      ).toISOString();
    }

    const updateData = {
      userId,
      totalReservations,
      completedReservations,
      noShowCount,
      noShowDates,
      noShowRate: Math.round(noShowRate * 100) / 100,
      isSuspended,
      suspendedUntil,
      updatedAt: FieldValue.serverTimestamp(),
    };

    transaction.set(reliabilityRef, updateData, { merge: true });

    return {
      userId,
      totalReservations,
      completedReservations,
      noShowCount,
      noShowDates,
      noShowRate: Math.round(noShowRate * 100) / 100,
      isSuspended,
      suspendedUntil: suspendedUntil || undefined,
      updatedAt: nowISO,
    } as UserReliability;
  });
}

// =================================================================
// CHECK SUSPENSION
// =================================================================

/**
 * Checks if a user is currently suspended from making reservations.
 * If suspension has expired, automatically lifts it.
 */
export async function checkSuspension(
  userId: string
): Promise<{ isSuspended: boolean; suspendedUntil?: string }> {
  const db = await getAdminFirestore();
  const reliabilityRef = db.collection(COLLECTIONS.USER_RELIABILITY).doc(userId);
  const snap = await reliabilityRef.get();

  if (!snap.exists) return { isSuspended: false };

  const d = snap.data()!;
  if (!d.isSuspended) return { isSuspended: false };

  // Check if suspension has expired
  const now = new Date();
  if (d.suspendedUntil && new Date(d.suspendedUntil) <= now) {
    // Lift suspension
    await reliabilityRef.update({
      isSuspended: false,
      suspendedUntil: null,
      noShowDates: [], // Reset rolling window
      updatedAt: FieldValue.serverTimestamp(),
    });
    return { isSuspended: false };
  }

  return {
    isSuspended: true,
    suspendedUntil: d.suspendedUntil,
  };
}

