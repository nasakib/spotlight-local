import { getAdminFirestore } from '@/lib/firebase-server';
import { COLLECTIONS } from '@/lib/collections';
import { FieldValue } from 'firebase-admin/firestore';
import { grantCredits } from '@/services/server/firestore/microtransactions';

/** Affiliate commission rate: 10% of credits spent. */
const AFFILIATE_COMMISSION_RATE = 0.10;

export interface AffiliateReferral {
  id: string;
  referralCode: string;
  referrerId: string;
  referrerType: 'USER' | 'BUSINESS';
  referredEntityId: string;
  referredAction: 'business_signup' | 'ad_purchase';
  creditAmount: number;
  commissionEarned: number;
  createdAt: string;
}

/**
 * Generates a unique referral code for a creator/influencer (Day 40).
 * Format: SL-{first 4 chars of userId}-{random 4 chars}
 */
export async function generateReferralCode(userId: string): Promise<string> {
  const db = await getAdminFirestore();
  const userPrefix = userId.substring(0, 4).toUpperCase();
  const randomSuffix = Math.random().toString(36).substring(2, 6).toUpperCase();
  const code = `SL-${userPrefix}-${randomSuffix}`;

  // Store the referral code on the user document
  await db.collection(COLLECTIONS.USERS).doc(userId).update({
    referralCode: code,
    updatedAt: FieldValue.serverTimestamp(),
  });

  return code;
}

/**
 * Validates a referral code and returns the referrer's user ID.
 * Returns null if the code is invalid.
 */
export async function validateReferralCode(code: string): Promise<string | null> {
  if (!code || !code.startsWith('SL-')) return null;

  const db = await getAdminFirestore();
  const snapshot = await db.collection(COLLECTIONS.USERS)
    .where('referralCode', '==', code)
    .limit(1)
    .get();

  if (snapshot.empty) return null;
  return snapshot.docs[0].id;
}

/**
 * Processes an affiliate referral when a referred action occurs.
 * Uses a Firestore Transaction to safely credit the influencer's ledger.
 *
 * @param referralCode The referral code used
 * @param referredEntityId The ID of the entity that was referred (business or campaign)
 * @param action The type of referred action
 * @param creditAmount The amount of credits involved in the transaction
 */
export async function processAffiliateReferral(
  referralCode: string,
  referredEntityId: string,
  action: 'business_signup' | 'ad_purchase',
  creditAmount: number
): Promise<{ success: boolean; commission?: number; error?: string }> {
  const referrerId = await validateReferralCode(referralCode);
  if (!referrerId) {
    return { success: false, error: 'Invalid referral code.' };
  }

  const db = await getAdminFirestore();
  const commission = Math.floor(creditAmount * AFFILIATE_COMMISSION_RATE);

  if (commission <= 0) {
    return { success: true, commission: 0 };
  }

  try {
    await db.runTransaction(async (transaction) => {
      // Check for duplicate referral (idempotency)
      const existingSnap = await transaction.get(
        db.collection('affiliate_referrals')
          .where('referralCode', '==', referralCode)
          .where('referredEntityId', '==', referredEntityId)
          .where('referredAction', '==', action)
          .limit(1)
      );

      if (!existingSnap.empty) {
        throw new Error('DUPLICATE_REFERRAL');
      }

      // Record the referral
      const referralRef = db.collection('affiliate_referrals').doc();
      transaction.set(referralRef, {
        id: referralRef.id,
        referralCode,
        referrerId,
        referrerType: 'USER',
        referredEntityId,
        referredAction: action,
        creditAmount,
        commissionEarned: commission,
        createdAt: FieldValue.serverTimestamp(),
      });
    });

    // Credit the influencer (outside transaction since grantCredits has its own)
    await grantCredits(
      referrerId,
      'USER',
      commission,
      `Affiliate commission: ${action} (${referralCode})`
    );

    return { success: true, commission };
  } catch (error) {
    if (error instanceof Error && error.message === 'DUPLICATE_REFERRAL') {
      return { success: true, commission: 0 }; // Already processed, idempotent
    }
    console.error('[Affiliate] Error processing referral:', error);
    return { success: false, error: 'Failed to process referral.' };
  }
}

