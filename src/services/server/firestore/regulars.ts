'use server';

import { getAdminFirestore } from '@/lib/firebase-server';
import { COLLECTIONS, SUBCOLLECTIONS } from '@/lib/collections';
import { FieldValue } from 'firebase-admin/firestore';
import { serializeTimestamp } from '@/services/server/db-helpers';
import type { RegularStatus } from '@/lib/types';

// =================================================================
// CONSTANTS
// =================================================================

/** Rolling window for visit counting (30 days in ms) */
const ROLLING_WINDOW_MS = 30 * 24 * 60 * 60 * 1000;

/** Default visit threshold for Regular status */
const DEFAULT_THRESHOLD = 5;

/** Visits needed for VIP tier */
const VIP_THRESHOLD = 15;

// =================================================================
// RECORD VISIT
// =================================================================

/**
 * Records a visit for a user at a business. Updates the rolling visit window,
 * checks threshold for Regular/VIP promotion, and applies business-configured perks.
 *
 * Path: businesses/{businessId}/regulars/{userId}
 */
export async function recordVisit(
  userId: string,
  businessId: string
): Promise<RegularStatus> {
  const db = await getAdminFirestore();

  const regularRef = db
    .collection(COLLECTIONS.BUSINESSES)
    .doc(businessId)
    .collection(SUBCOLLECTIONS.REGULARS)
    .doc(userId);

  const businessRef = db.collection(COLLECTIONS.BUSINESSES).doc(businessId);

  return await db.runTransaction(async (transaction) => {
    const regularSnap = await transaction.get(regularRef);
    const businessSnap = await transaction.get(businessRef);

    const now = new Date();
    const nowISO = now.toISOString();
    const cutoff = new Date(now.getTime() - ROLLING_WINDOW_MS).toISOString();

    // Get business config
    const bizData = businessSnap.data();
    const threshold = bizData?.regularThreshold || DEFAULT_THRESHOLD;
    const businessPerks = bizData?.regularPerks || {
      discountPercent: undefined,
      lineSkip: false,
      suggestionAccess: true,
    };

    let existingData: Partial<RegularStatus> = {};
    if (regularSnap.exists) {
      existingData = regularSnap.data() as Partial<RegularStatus>;
    }

    // Prune old visit dates outside the rolling window and add today
    const existingDates = (existingData.visitDates || []).filter(
      (d: string) => d >= cutoff
    );
    existingDates.push(nowISO);

    const visitCount = existingDates.length;

    // Determine tier
    let tier: 'visitor' | 'regular' | 'vip' = 'visitor';
    let isRegular = false;
    let regularSince = existingData.regularSince;

    if (visitCount >= VIP_THRESHOLD) {
      tier = 'vip';
      isRegular = true;
      if (!regularSince) regularSince = nowISO;
    } else if (visitCount >= threshold) {
      tier = 'regular';
      isRegular = true;
      if (!regularSince) regularSince = nowISO;
    }

    // Apply perks based on tier
    const perks = isRegular
      ? {
          discountPercent: businessPerks.discountPercent,
          lineSkip: tier === 'vip' ? true : businessPerks.lineSkip || false,
          suggestionAccess: businessPerks.suggestionAccess ?? true,
        }
      : undefined;

    const updateData = {
      userId,
      businessId,
      visitCount,
      visitDates: existingDates,
      isRegular,
      regularSince: regularSince || null,
      tier,
      perks: perks || null,
      updatedAt: FieldValue.serverTimestamp(),
      ...(regularSnap.exists ? {} : { createdAt: FieldValue.serverTimestamp() }),
    };

    transaction.set(regularRef, updateData, { merge: true });

    return {
      id: userId,
      userId,
      businessId,
      visitCount,
      visitDates: existingDates,
      isRegular,
      regularSince,
      tier,
      perks,
      createdAt: existingData.createdAt || nowISO,
      updatedAt: nowISO,
    } as RegularStatus;
  });
}

// =================================================================
// GET REGULAR STATUS
// =================================================================

/**
 * Gets the regular status for a user at a specific business.
 */
export async function getRegularStatus(
  userId: string,
  businessId: string
): Promise<RegularStatus | null> {
  const db = await getAdminFirestore();

  const snap = await db
    .collection(COLLECTIONS.BUSINESSES)
    .doc(businessId)
    .collection(SUBCOLLECTIONS.REGULARS)
    .doc(userId)
    .get();

  if (!snap.exists) return null;

  const d = snap.data()!;
  return {
    id: snap.id,
    userId: d.userId,
    businessId: d.businessId,
    visitCount: d.visitCount || 0,
    visitDates: d.visitDates || [],
    isRegular: d.isRegular || false,
    regularSince: d.regularSince || undefined,
    tier: d.tier || 'visitor',
    perks: d.perks || undefined,
    createdAt: serializeTimestamp(d.createdAt),
    updatedAt: serializeTimestamp(d.updatedAt),
  } as RegularStatus;
}

// =================================================================
// GET REGULARS FOR BUSINESS
// =================================================================

/**
 * Lists all regulars for a business (users with isRegular == true).
 */
export async function getRegularsForBusiness(
  businessId: string
): Promise<RegularStatus[]> {
  const db = await getAdminFirestore();

  const snap = await db
    .collection(COLLECTIONS.BUSINESSES)
    .doc(businessId)
    .collection(SUBCOLLECTIONS.REGULARS)
    .where('isRegular', '==', true)
    .orderBy('visitCount', 'desc')
    .get();

  return snap.docs.map((doc) => {
    const d = doc.data();
    return {
      id: doc.id,
      userId: d.userId,
      businessId: d.businessId,
      visitCount: d.visitCount || 0,
      visitDates: d.visitDates || [],
      isRegular: true,
      regularSince: d.regularSince || undefined,
      tier: d.tier || 'regular',
      perks: d.perks || undefined,
      createdAt: serializeTimestamp(d.createdAt),
      updatedAt: serializeTimestamp(d.updatedAt),
    } as RegularStatus;
  });
}

// =================================================================
// REVOKE REGULAR STATUS
// =================================================================

/**
 * Business owner manually revokes a user's regular status.
 */
export async function revokeRegularStatus(
  userId: string,
  businessId: string
): Promise<void> {
  const db = await getAdminFirestore();

  await db
    .collection(COLLECTIONS.BUSINESSES)
    .doc(businessId)
    .collection(SUBCOLLECTIONS.REGULARS)
    .doc(userId)
    .update({
      isRegular: false,
      tier: 'visitor',
      perks: null,
      regularSince: null,
      updatedAt: FieldValue.serverTimestamp(),
    });
}

