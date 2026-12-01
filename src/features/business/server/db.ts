'use server';

import { getAdminFirestore } from '@/lib/firebase-server';
import { sanitizeForFirestore } from '@/shared/utils/firestore';
import { COLLECTIONS } from '@/lib/collections';
import { FieldValue } from 'firebase-admin/firestore';
import { withCache } from '@/lib/cache';
import type { BusinessIncentive, BusinessProfile } from '@/lib/types';
import {
  normalizeBusinessIncentives,
  normalizeBusinessProfileData,
  normalizeManagedBusinessIds,
  toBusinessProfileSnapshot,
} from '@/shared/business/profile';
import { signLedgerEntry } from '@/services/server/firestore/microtransactions';

type BusinessProfileUpsertInput = Omit<BusinessProfile, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>;

const INCENTIVE_TYPES: BusinessIncentive['type'][] = [
  'discount_percent',
  'bonus_points',
  'bundle',
  'service_credit',
];

function mapBusinessDoc(
  doc: FirebaseFirestore.DocumentSnapshot<FirebaseFirestore.DocumentData>
): BusinessProfile | null {
  if (!doc.exists) return null;
  return toBusinessProfileSnapshot(doc.id, doc.data() || {});
}

async function resolvePrimaryBusinessId(ownerId: string, preferredBusinessId?: string): Promise<string> {
  const db = await getAdminFirestore();

  if (preferredBusinessId) {
    const preferredDoc = await db.collection(COLLECTIONS.BUSINESSES).doc(preferredBusinessId).get();
    if (preferredDoc.exists) {
      const preferredOwnerId = preferredDoc.data()?.ownerId;
      if (!preferredOwnerId || preferredOwnerId === ownerId) {
        return preferredBusinessId;
      }
    }
  }

  const legacyDoc = await db.collection(COLLECTIONS.BUSINESSES).doc(ownerId).get();
  if (legacyDoc.exists) {
    const legacyOwnerId = legacyDoc.data()?.ownerId;
    if (!legacyOwnerId || legacyOwnerId === ownerId) {
      return legacyDoc.id;
    }
  }

  const querySnapshot = await db
    .collection(COLLECTIONS.BUSINESSES)
    .where('ownerId', '==', ownerId)
    .limit(1)
    .get();
  if (!querySnapshot.empty) {
    return querySnapshot.docs[0].id;
  }

  return ownerId;
}

// =================================================================
// BUSINESS PROFILES
// =================================================================

/**
 * Creates or updates a business profile.
 */
export async function upsertBusinessProfile(
  ownerId: string,
  profileData: BusinessProfileUpsertInput,
  businessId?: string
): Promise<void> {
  const db = await getAdminFirestore();
  if (!ownerId) {
    throw new Error('User is not authenticated.');
  }

  const targetBusinessId = businessId || ownerId;
  const profileRef = db.collection(COLLECTIONS.BUSINESSES).doc(targetBusinessId);
  const userRef = db.collection(COLLECTIONS.USERS).doc(ownerId);

  await db.runTransaction(async (transaction) => {
    const profileSnap = await transaction.get(profileRef);
    const userSnap = await transaction.get(userRef);
    const existingData = profileSnap.data() || {};
    const existingOwnerId = existingData.ownerId;

    if (profileSnap.exists && typeof existingOwnerId === 'string' && existingOwnerId !== ownerId) {
      throw new Error('You do not have permission to update this business profile.');
    }

    const dataToSave = {
      ...normalizeBusinessProfileData(
        profileData as Partial<BusinessProfile> & Record<string, unknown>,
        ownerId,
        existingData
      ),
      updatedAt: FieldValue.serverTimestamp(),
      createdAt: profileSnap.exists
        ? existingData.createdAt || FieldValue.serverTimestamp()
        : FieldValue.serverTimestamp(),
    };

    transaction.set(profileRef, sanitizeForFirestore(dataToSave), { merge: true });

    const managedBusinessIds = normalizeManagedBusinessIds(userSnap.data()?.managedBusinessIds);
    if (!managedBusinessIds.includes(targetBusinessId)) {
      transaction.set(
        userRef,
        sanitizeForFirestore({
          managedBusinessIds: [...managedBusinessIds, targetBusinessId],
          updatedAt: FieldValue.serverTimestamp(),
        }),
        { merge: true }
      );
    }
  });
}

/**
 * Creates a new business profile for a user and returns the created profile.
 */
export async function createBusinessProfile(
  ownerId: string,
  profileData: BusinessProfileUpsertInput
): Promise<BusinessProfile> {
  const db = await getAdminFirestore();
  if (!ownerId) {
    throw new Error('User is not authenticated.');
  }

  const profileRef = db.collection(COLLECTIONS.BUSINESSES).doc();
  await upsertBusinessProfile(ownerId, profileData, profileRef.id);

  const saved = await profileRef.get();
  const mapped = mapBusinessDoc(saved);
  if (!mapped) {
    throw new Error('Failed to create business profile.');
  }
  return mapped;
}

/**
 * Gets the primary business profile for a user.
 */
export async function getBusinessProfileForUser(userId: string): Promise<BusinessProfile | null> {
  const businesses = await getBusinessProfilesForOwner(userId);
  return businesses[0] || null;
}

/**
 * Gets all business profiles owned by a user.
 */
export async function getBusinessProfilesForOwner(ownerId: string): Promise<BusinessProfile[]> {
  const db = await getAdminFirestore();
  if (!ownerId) return [];

  const [legacySnap, ownedQuery] = await Promise.all([
    db.collection(COLLECTIONS.BUSINESSES).doc(ownerId).get(),
    db.collection(COLLECTIONS.BUSINESSES).where('ownerId', '==', ownerId).get(),
  ]);

  const merged = new Map<string, BusinessProfile>();

  const legacyMapped = mapBusinessDoc(legacySnap);
  if (legacyMapped && legacyMapped.ownerId === ownerId) {
    merged.set(legacyMapped.id, legacyMapped);
  }

  for (const docSnap of ownedQuery.docs) {
    const mapped = mapBusinessDoc(docSnap);
    if (mapped) {
      merged.set(mapped.id, mapped);
    }
  }

  return Array.from(merged.values());
}

/**
 * Gets a business profile by business document ID.
 */
export async function getBusinessProfileByBusinessId(businessId: string): Promise<BusinessProfile | null> {
  const db = await getAdminFirestore();
  if (!businessId) return null;

  const docSnap = await db.collection(COLLECTIONS.BUSINESSES).doc(businessId).get();
  return mapBusinessDoc(docSnap);
}

/**
 * Gets a business profile by place ID.
 */
export async function getBusinessProfileById(placeId: string | undefined | null): Promise<BusinessProfile | null> {
  const db = await getAdminFirestore();
  if (!placeId) return null;

  const cacheKey = `business-profile:${placeId}`;
  return withCache(cacheKey, 10 * 60 * 1000, async () => {
    const q = db.collection(COLLECTIONS.BUSINESSES).where('placeId', '==', placeId).limit(1);
    const querySnapshot = await q.get();

    if (!querySnapshot.empty) {
      const docSnap = querySnapshot.docs[0];
      return { id: docSnap.id, ...docSnap.data() } as BusinessProfile;
    }
    return null;
  });
}

/**
 * Owner-uploaded photos for a place, matched by place id first and name second.
 * Used by place search so a business profile photo wins over a generic image.
 */
export async function getBusinessPhotosForPlace(
  placeId?: string | null,
  name?: string | null
): Promise<string[]> {
  const db = await getAdminFirestore();

  if (placeId) {
    const byPlace = await db.collection(COLLECTIONS.BUSINESSES).where('placeId', '==', placeId).limit(1).get();
    const photos = byPlace.docs[0]?.data()?.photos;
    if (Array.isArray(photos) && photos.length > 0) {
      return photos.filter((photo): photo is string => typeof photo === 'string' && photo.length > 0);
    }
  }

  if (name) {
    const byName = await db.collection(COLLECTIONS.BUSINESSES).where('name', '==', name).limit(1).get();
    const photos = byName.docs[0]?.data()?.photos;
    if (Array.isArray(photos) && photos.length > 0) {
      return photos.filter((photo): photo is string => typeof photo === 'string' && photo.length > 0);
    }
  }

  return [];
}

/**
 * Gets all business profiles with promotions.
 */
export async function getAllBusinessProfilesWithPromotions(): Promise<BusinessProfile[]> {
  const db = await getAdminFirestore();
  const querySnapshot = await db.collection(COLLECTIONS.BUSINESSES).get();

  return querySnapshot.docs.map(doc => mapBusinessDoc(doc))
  .filter((profile): profile is BusinessProfile => Boolean(profile))
  .filter(profile => (profile.promotions && profile.promotions.trim() !== "") || (profile.endOfDayDeals && profile.endOfDayDeals.trim() !== ""));
}

/**
 * Updates the structured menu for a business.
 */
export async function updateMenu(
  businessId: string,
  menuItems: { id: string; name: string; description?: string; price?: number; category?: string; isAvailable?: boolean }[]
): Promise<void> {
  const db = await getAdminFirestore();
  await db.collection(COLLECTIONS.BUSINESSES).doc(businessId).update({
    menuItems,
    updatedAt: FieldValue.serverTimestamp(),
  });
}

/**
 * Gets the structured menu for a business.
 */
export async function getMenu(
  businessId: string
): Promise<{ id: string; name: string; description?: string; price?: number; category?: string; isAvailable?: boolean }[]> {
  const db = await getAdminFirestore();
  const snap = await db.collection(COLLECTIONS.BUSINESSES).doc(businessId).get();
  if (!snap.exists) return [];
  return snap.data()?.menuItems || [];
}

/**
 * Updates reservation and regular config for a business.
 */
export async function updateBusinessConfig(
  businessId: string,
  config: {
    acceptsReservations?: boolean;
    maxConcurrentReservations?: number;
    regularThreshold?: number;
    regularPerks?: { discountPercent?: number; lineSkip?: boolean; suggestionAccess?: boolean };
  }
): Promise<void> {
  const db = await getAdminFirestore();
  await db.collection(COLLECTIONS.BUSINESSES).doc(businessId).update({
    ...config,
    updatedAt: FieldValue.serverTimestamp(),
  });
}

/**
 * Adds ad credits to a business profile.
 */
export async function addCreditsToBusiness(userId: string, credits: number): Promise<void> {
  const db = await getAdminFirestore();
  if (!userId) {
    throw new Error('User is not authenticated.');
  }

  const businessId = await resolvePrimaryBusinessId(userId);
  const profileRef = db.collection(COLLECTIONS.BUSINESSES).doc(businessId);
  const docSnap = await profileRef.get();

  if (docSnap.exists) {
    const ownerId = docSnap.data()?.ownerId;
    if (typeof ownerId === 'string' && ownerId !== userId) {
      throw new Error('Business does not belong to this user.');
    }

    await profileRef.update({
      adCredits: FieldValue.increment(credits),
      updatedAt: FieldValue.serverTimestamp(),
    });
  } else {
    const dataToSave = normalizeBusinessProfileData(
      {
        adCredits: credits,
        name: 'My Business',
        address: 'Address pending',
      },
      userId
    );

    await profileRef.set({
      ...dataToSave,
      createdAt: FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp(),
    });
  }
}

/**
 * Adds ad credits to a business profile exactly once for a Stripe checkout session.
 */
export async function addCreditsToBusinessForSession(
  userId: string,
  credits: number,
  sessionId: string,
  businessId?: string
): Promise<void> {
  const db = await getAdminFirestore();
  if (!userId) {
    throw new Error('User is not authenticated.');
  }
  if (!sessionId) {
    throw new Error('Stripe session ID is required.');
  }

  const resolvedBusinessId = await resolvePrimaryBusinessId(userId, businessId);
  const profileRef = db.collection(COLLECTIONS.BUSINESSES).doc(resolvedBusinessId);
  const userRef = db.collection(COLLECTIONS.USERS).doc(userId);

  await db.runTransaction(async (transaction) => {
    const docSnap = await transaction.get(profileRef);
    const userSnap = await transaction.get(userRef);
    const processedSessions = (docSnap.data()?.processedCreditPurchaseSessions as string[] | undefined) || [];

    if (processedSessions.includes(sessionId)) {
      return;
    }

    if (docSnap.exists) {
      const ownerId = docSnap.data()?.ownerId;
      if (typeof ownerId === 'string' && ownerId !== userId) {
        throw new Error('Business does not belong to this user.');
      }

      transaction.update(profileRef, {
        adCredits: FieldValue.increment(credits),
        processedCreditPurchaseSessions: FieldValue.arrayUnion(sessionId),
        updatedAt: FieldValue.serverTimestamp(),
      });
    } else {
      const profileData = normalizeBusinessProfileData(
        {
          adCredits: credits,
          name: 'My Business',
          address: 'Address pending',
        },
        userId
      );

      transaction.set(profileRef, {
        ...profileData,
        processedCreditPurchaseSessions: [sessionId],
        createdAt: FieldValue.serverTimestamp(),
        updatedAt: FieldValue.serverTimestamp(),
      });
    }

    const managedBusinessIds = normalizeManagedBusinessIds(userSnap.data()?.managedBusinessIds);
    if (!managedBusinessIds.includes(resolvedBusinessId)) {
      transaction.set(
        userRef,
        {
          managedBusinessIds: [...managedBusinessIds, resolvedBusinessId],
          updatedAt: FieldValue.serverTimestamp(),
        },
        { merge: true }
      );
    }
  });
}

export interface BusinessTopOffResult {
  businessId: string;
  transferredCredits: number;
  deductedFromWallet: number;
  deductedFromLegacyAdCredits: number;
  remainingWalletBalance: number;
  remainingLegacyAdCredits: number;
  businessAdCredits: number;
}

/**
 * Moves credits from the user's own balance into one of their business balances.
 */
export async function topOffBusinessFromUserBalance(
  ownerId: string,
  businessId: string,
  credits: number
): Promise<BusinessTopOffResult> {
  const db = await getAdminFirestore();
  if (!ownerId) {
    throw new Error('User is not authenticated.');
  }
  if (!businessId) {
    throw new Error('Business ID is required.');
  }
  if (!Number.isFinite(credits) || credits <= 0) {
    throw new Error('Transfer amount must be greater than zero.');
  }

  const userRef = db.collection(COLLECTIONS.USERS).doc(ownerId);
  const businessRef = db.collection(COLLECTIONS.BUSINESSES).doc(businessId);
  const ledgerRef = db.collection(COLLECTIONS.LEDGER).doc();
  const transactionRef = db.collection(COLLECTIONS.TRANSACTIONS).doc(ledgerRef.id);

  let result: BusinessTopOffResult | null = null;

  await db.runTransaction(async (transaction) => {
    const userSnap = await transaction.get(userRef);
    const businessSnap = await transaction.get(businessRef);

    if (!userSnap.exists) {
      throw new Error('Unable to locate user balance record.');
    }
    if (!businessSnap.exists) {
      throw new Error('Business profile not found.');
    }

    const businessOwnerId = businessSnap.data()?.ownerId;
    if (typeof businessOwnerId === 'string' && businessOwnerId !== ownerId) {
      throw new Error('You can only top off businesses you own.');
    }

    const walletBalance = Number(userSnap.data()?.walletBalance || 0);
    const legacyAdCredits = Number(userSnap.data()?.adCredits || 0);
    const availableBalance = walletBalance + legacyAdCredits;

    if (availableBalance < credits) {
      throw new Error(`Insufficient balance. Need ${credits}, have ${availableBalance}.`);
    }

    const deductedFromWallet = Math.min(walletBalance, credits);
    const deductedFromLegacyAdCredits = Math.max(0, credits - deductedFromWallet);

    const userUpdates: Record<string, unknown> = {
      updatedAt: FieldValue.serverTimestamp(),
    };
    if (deductedFromWallet > 0) {
      userUpdates.walletBalance = FieldValue.increment(-deductedFromWallet);
    }
    if (deductedFromLegacyAdCredits > 0) {
      userUpdates.adCredits = FieldValue.increment(-deductedFromLegacyAdCredits);
    }

    transaction.set(userRef, userUpdates, { merge: true });
    transaction.update(businessRef, {
      adCredits: FieldValue.increment(credits),
      ownerId: ownerId,
      updatedAt: FieldValue.serverTimestamp(),
    });

    const signaturePayload = {
      type: 'business_credit_topoff',
      amount: credits,
      payerId: ownerId,
      receiverId: businessId,
    };
    const signature = await signLedgerEntry(signaturePayload);

    transaction.set(
      ledgerRef,
      sanitizeForFirestore({
        transactionId: ledgerRef.id,
        type: 'business_credit_topoff',
        payerId: ownerId,
        payerType: 'USER',
        receiverId: businessId,
        receiverType: 'BUSINESS',
        amount: credits,
        deductedFromWallet,
        deductedFromLegacyAdCredits,
        signature,
        createdAt: FieldValue.serverTimestamp(),
      })
    );

    transaction.set(
      transactionRef,
      sanitizeForFirestore({
        userId: ownerId,
        actorType: 'USER',
        type: 'business_credit_topoff',
        status: 'completed',
        description: `Transferred ${credits} credits from personal balance into business ${businessId}.`,
        productName: 'Business Credit Top-Off',
        currency: 'credits',
        amount: credits,
        subtotalAmount: credits,
        creditsGranted: credits,
        referenceId: businessId,
        referenceType: 'business',
        receiptNumber: `TOP-${ledgerRef.id.slice(-10).toUpperCase()}`,
        metadata: {
          source: 'owner_balance_topoff',
          deductedFromWallet: String(deductedFromWallet),
          deductedFromLegacyAdCredits: String(deductedFromLegacyAdCredits),
        },
        completedAt: new Date().toISOString(),
        createdAt: FieldValue.serverTimestamp(),
        updatedAt: FieldValue.serverTimestamp(),
      })
    );

    const businessCredits = Number(businessSnap.data()?.adCredits || 0) + credits;
    result = {
      businessId,
      transferredCredits: credits,
      deductedFromWallet,
      deductedFromLegacyAdCredits,
      remainingWalletBalance: walletBalance - deductedFromWallet,
      remainingLegacyAdCredits: legacyAdCredits - deductedFromLegacyAdCredits,
      businessAdCredits: businessCredits,
    };
  });

  if (!result) {
    throw new Error('Failed to transfer credits.');
  }

  return result;
}

export interface BusinessIncentiveInput {
  title: string;
  description?: string;
  type: BusinessIncentive['type'];
  value: number;
  threshold?: number;
}

/**
 * Adds a new incentive configuration to a business profile.
 */
export async function addBusinessIncentive(
  ownerId: string,
  businessId: string,
  incentive: BusinessIncentiveInput
): Promise<BusinessIncentive> {
  const db = await getAdminFirestore();
  const businessRef = db.collection(COLLECTIONS.BUSINESSES).doc(businessId);

  if (!INCENTIVE_TYPES.includes(incentive.type)) {
    throw new Error('Unsupported incentive type.');
  }

  const incentiveId = db.collection(COLLECTIONS.BUSINESSES).doc().id;
  const now = new Date().toISOString();

  const incentiveRecord: BusinessIncentive = {
    id: incentiveId,
    title: incentive.title.trim(),
    description: incentive.description?.trim() || undefined,
    type: incentive.type,
    value: Number(incentive.value),
    threshold: Number(incentive.threshold || 0),
    isActive: true,
    createdAt: now,
    updatedAt: now,
  };

  await db.runTransaction(async (transaction) => {
    const businessSnap = await transaction.get(businessRef);
    if (!businessSnap.exists) {
      throw new Error('Business profile not found.');
    }

    const businessOwnerId = businessSnap.data()?.ownerId;
    if (typeof businessOwnerId === 'string' && businessOwnerId !== ownerId) {
      throw new Error('You can only manage incentives for your own business.');
    }

    const existingIncentives = normalizeBusinessIncentives(businessSnap.data()?.incentives);
    transaction.update(businessRef, {
      incentives: [...existingIncentives, incentiveRecord],
      updatedAt: FieldValue.serverTimestamp(),
    });
  });

  return incentiveRecord;
}

/**
 * Toggles an incentive active/inactive status.
 */
export async function setBusinessIncentiveStatus(
  ownerId: string,
  businessId: string,
  incentiveId: string,
  isActive: boolean
): Promise<BusinessIncentive[]> {
  const db = await getAdminFirestore();
  const businessRef = db.collection(COLLECTIONS.BUSINESSES).doc(businessId);
  const now = new Date().toISOString();

  let updatedIncentives: BusinessIncentive[] = [];

  await db.runTransaction(async (transaction) => {
    const businessSnap = await transaction.get(businessRef);
    if (!businessSnap.exists) {
      throw new Error('Business profile not found.');
    }

    const businessOwnerId = businessSnap.data()?.ownerId;
    if (typeof businessOwnerId === 'string' && businessOwnerId !== ownerId) {
      throw new Error('You can only manage incentives for your own business.');
    }

    const incentives = normalizeBusinessIncentives(businessSnap.data()?.incentives);
    const found = incentives.some((entry) => entry.id === incentiveId);
    if (!found) {
      throw new Error('Incentive not found.');
    }

    updatedIncentives = incentives.map((entry) =>
      entry.id === incentiveId
        ? {
            ...entry,
            isActive,
            updatedAt: now,
          }
        : entry
    );

    transaction.update(businessRef, {
      incentives: updatedIncentives,
      updatedAt: FieldValue.serverTimestamp(),
    });
  });

  return updatedIncentives;
}


