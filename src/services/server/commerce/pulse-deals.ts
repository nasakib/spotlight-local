import { getAdminFirestore } from '@/lib/firebase-server';
import { COLLECTIONS } from '@/lib/collections';
import { FieldValue } from 'firebase-admin/firestore';
import { deductCredits } from '@/services/server/firestore/microtransactions';
import { calculateGeohash, getDistanceInMeters } from '@/services/server/geohash';

export interface PulseDeal {
  id: string;
  businessId: string;
  title: string;
  description: string;
  targetVibe: string;
  maxRedemptions: number;
  currentRedemptions: number;
  status: 'active' | 'paused' | 'completed';
  latitude?: number;
  longitude?: number;
  geohash?: string;
  createdAt: string;
  updatedAt: string;
}

export interface ClaimedDeal {
  id: string;
  dealId: string;
  userId: string;
  businessId: string;
  status: 'claimed' | 'redeemed';
  claimedAt: string;
  redeemedAt?: string;
}

const REDEMPTION_COMMISSION_CREDITS = 10; // $1.00 equivalent

export async function createPulseDeal(
  businessId: string,
  title: string,
  description: string,
  targetVibe: string,
  maxRedemptions: number
): Promise<PulseDeal> {
  const db = await getAdminFirestore();

  // Try to pull location from the business profile
  let latitude: number | undefined;
  let longitude: number | undefined;

  try {
    const bizSnap = await db.collection(COLLECTIONS.BUSINESSES).doc(businessId).get();
    if (bizSnap.exists) {
      const bizData = bizSnap.data() ?? {};
      if (bizData.latitude != null && bizData.longitude != null) {
        latitude = bizData.latitude;
        longitude = bizData.longitude;
      }
    }
  } catch {
    // Best-effort
  }

  const dealRef = db.collection('pulse_deals').doc();
  const id = dealRef.id;
  const now = new Date().toISOString();

  const geohash = (latitude != null && longitude != null)
    ? calculateGeohash(latitude, longitude)
    : undefined;

  const deal: PulseDeal = {
    id,
    businessId,
    title,
    description,
    targetVibe,
    maxRedemptions,
    currentRedemptions: 0,
    status: 'active',
    latitude,
    longitude,
    geohash,
    createdAt: now,
    updatedAt: now,
  };

  await dealRef.set({
    ...deal,
    createdAt: FieldValue.serverTimestamp(),
    updatedAt: FieldValue.serverTimestamp(),
  });

  return deal;
}

export async function getActivePulseDealsByVibe(
  vibe: string,
  userLat?: number,
  userLng?: number
): Promise<PulseDeal[]> {
  const db = await getAdminFirestore();

  const snapshot = await db.collection('pulse_deals')
    .where('status', '==', 'active')
    .where('targetVibe', '==', vibe)
    .limit(50)
    .get();

  if (snapshot.empty) return [];

  const deals = snapshot.docs.map(doc => doc.data() as PulseDeal);

  if (userLat == null || userLng == null) {
    return deals; // No location, return all matching vibes
  }

  // Filter deals within 30 miles (Local/City level)
  const MAX_RADIUS_METERS = 30 * 1609.34;
  
  return deals.filter(deal => {
    if (deal.latitude == null || deal.longitude == null) return true; // Global deals? Sure.
    const dist = getDistanceInMeters(userLat, userLng, deal.latitude, deal.longitude);
    return dist <= MAX_RADIUS_METERS;
  });
}

export async function claimPulseDeal(userId: string, dealId: string): Promise<ClaimedDeal> {
  const db = await getAdminFirestore();

  const dealRef = db.collection('pulse_deals').doc(dealId);
  const claimRef = db.collection('claimed_deals').doc(); // Auto ID
  const now = new Date().toISOString();

  let claimed: ClaimedDeal | null = null;

  await db.runTransaction(async (transaction) => {
    const dealSnap = await transaction.get(dealRef);
    if (!dealSnap.exists) {
      throw new Error('Deal not found.');
    }

    const deal = dealSnap.data() as PulseDeal;
    if (deal.status !== 'active') {
      throw new Error('This deal is no longer active.');
    }

    if (deal.currentRedemptions >= deal.maxRedemptions) {
      transaction.update(dealRef, { status: 'completed' });
      throw new Error('This deal has reached its maximum redemptions.');
    }

    // Check if user already claimed
    const existingClaimSnap = await db.collection('claimed_deals')
      .where('userId', '==', userId)
      .where('dealId', '==', dealId)
      .limit(1)
      .get();
      
    if (!existingClaimSnap.empty) {
      throw new Error('You have already claimed this deal.');
    }

    claimed = {
      id: claimRef.id,
      dealId,
      userId,
      businessId: deal.businessId,
      status: 'claimed',
      claimedAt: now,
    };

    transaction.set(claimRef, {
      ...claimed,
      claimedAt: FieldValue.serverTimestamp(),
    });
  });

  return claimed!;
}

export async function redeemPulseDeal(claimId: string): Promise<void> {
  const db = await getAdminFirestore();
  const claimRef = db.collection('claimed_deals').doc(claimId);

  let dealId = '';
  let businessId = '';

  await db.runTransaction(async (transaction) => {
    const claimSnap = await transaction.get(claimRef);
    if (!claimSnap.exists) {
      throw new Error('Claimed deal not found.');
    }

    const claimData = claimSnap.data() as ClaimedDeal;
    if (claimData.status === 'redeemed') {
      throw new Error('This deal has already been redeemed.');
    }

    dealId = claimData.dealId;
    businessId = claimData.businessId;
    
    const dealRef = db.collection('pulse_deals').doc(dealId);
    const dealSnap = await transaction.get(dealRef);
    
    if (dealSnap.exists) {
        const deal = dealSnap.data() as PulseDeal;
        const newCount = deal.currentRedemptions + 1;
        const newStatus = newCount >= deal.maxRedemptions ? 'completed' : deal.status;
        
        transaction.update(dealRef, {
            currentRedemptions: newCount,
            status: newStatus,
            updatedAt: FieldValue.serverTimestamp(),
        });
    }

    transaction.update(claimRef, {
      status: 'redeemed',
      redeemedAt: FieldValue.serverTimestamp(),
    });
  });

  // After successful transaction, deduct commission from business
  try {
      await deductCredits(businessId, 'BUSINESS', REDEMPTION_COMMISSION_CREDITS, `Commission fee for redeemed deal: ${dealId}`);
  } catch (err) {
      // If deduction fails (e.g., insufficient funds), we should ideally handle this (e.g. pause all deals for this business).
      // For now, we'll let it slide or log it, as the redemption already happened.
      console.error(`Failed to deduct commission for deal ${dealId} from business ${businessId}`, err);
      // We could pause the deal here if they run out of credits:
      await db.collection('pulse_deals').doc(dealId).update({ status: 'paused' });
  }
}

export async function getBusinessPulseDeals(businessId: string): Promise<PulseDeal[]> {
  const db = await getAdminFirestore();

  const snapshot = await db.collection('pulse_deals')
    .where('businessId', '==', businessId)
    .orderBy('createdAt', 'desc')
    .limit(50)
    .get();

  if (snapshot.empty) return [];

  return snapshot.docs.map(doc => doc.data() as PulseDeal);
}
