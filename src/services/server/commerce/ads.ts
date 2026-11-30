import { getAdminFirestore } from '@/lib/firebase-server';
import { COLLECTIONS } from '@/lib/collections';
import { FieldValue } from 'firebase-admin/firestore';
import { deductCredits, grantCredits } from '@/services/server/firestore/microtransactions';
import { calculateGeohash, getDistanceInMeters } from '@/services/server/geohash';

export interface AdCampaign {
  id: string;
  businessId: string;
  content: string;
  creditCost: number;
  remainingBudget: number;
  tier: 'local' | 'town' | 'city' | 'state' | 'nation' | 'world';
  status: 'active' | 'completed' | 'paused';
  // Geo-targeting fields
  latitude?: number;
  longitude?: number;
  geohash?: string;
  city?: string;
  state?: string;
  createdAt: string;
  updatedAt: string;
}

/** Miles radius for each tier. nation/world have no geo filter. */
const TIER_RADIUS_MILES: Record<string, number | null> = {
  local: 2,
  town: 10,
  city: 30,
  state: 200,
  nation: null,
  world: null,
};

const MILES_TO_METERS = 1609.34;

/**
 * Determines how many ads to show based on how many eligible campaigns exist nearby.
 * Sparse areas → fewer (or zero) ads. Dense areas → up to 3.
 */
function getAdCountFromDensity(eligibleCount: number): number {
  if (eligibleCount === 0) return 0;
  if (eligibleCount <= 2) return 1;
  if (eligibleCount <= 5) return 2;
  return 3; // hard cap
}

export async function createAdCampaign(
  businessId: string,
  content: string,
  creditCost: number,
  tier: 'local' | 'town' | 'city' | 'state' | 'nation' | 'world',
  latitude?: number,
  longitude?: number,
  city?: string,
  state?: string
): Promise<AdCampaign> {
  const db = await getAdminFirestore();

  // If no geo-targeting was provided, try to pull from the business profile.
  if (latitude == null || longitude == null) {
    try {
      const bizSnap = await db.collection(COLLECTIONS.BUSINESSES).doc(businessId).get();
      if (bizSnap.exists) {
        const bizData = bizSnap.data() ?? {};
        if (bizData.latitude != null && bizData.longitude != null) {
          latitude = bizData.latitude;
          longitude = bizData.longitude;
        }
        if (!city && bizData.city) city = bizData.city;
        if (!state && bizData.state) state = bizData.state;
      }
    } catch {
      // Best-effort — continue without geo data
    }
  }

  // Deduct credits from business
  await deductCredits(businessId, 'BUSINESS', creditCost, 'Create Ad Campaign');

  const campaignRef = db.collection(COLLECTIONS.AD_CAMPAIGNS).doc();
  const id = campaignRef.id;
  const now = new Date().toISOString();

  const geohash = (latitude != null && longitude != null)
    ? calculateGeohash(latitude, longitude)
    : undefined;

  const campaign: AdCampaign = {
    id,
    businessId,
    content,
    creditCost,
    remainingBudget: creditCost,
    tier,
    status: 'active',
    latitude,
    longitude,
    geohash,
    city,
    state,
    createdAt: now,
    updatedAt: now,
  };

  await campaignRef.set({
    ...campaign,
    createdAt: FieldValue.serverTimestamp(),
    updatedAt: FieldValue.serverTimestamp(),
  });

  return campaign;
}

export async function rewardFacilitator(
  facilitatorUserId: string,
  campaignId: string
): Promise<void> {
  const db = await getAdminFirestore();
  const CPC = 5; // Fixed Cost Per Click/Share
  const rewardAmount = Math.max(1, Math.floor(CPC * 0.20));

  await db.runTransaction(async (transaction) => {
    const campaignRef = db.collection(COLLECTIONS.AD_CAMPAIGNS).doc(campaignId);
    const campaignSnap = await transaction.get(campaignRef);

    if (!campaignSnap.exists) {
      throw new Error('Ad campaign not found.');
    }

    const campaignData = campaignSnap.data() as AdCampaign;

    if (campaignData.status !== 'active' || campaignData.remainingBudget < CPC) {
      throw new Error('Ad campaign is not active or has insufficient budget.');
    }

    const newBudget = campaignData.remainingBudget - CPC;
    const newStatus = newBudget < CPC ? 'completed' : 'active';

    transaction.update(campaignRef, {
      remainingBudget: newBudget,
      status: newStatus,
      updatedAt: FieldValue.serverTimestamp(),
    });
  });

  // After successful transaction, grant credits to the facilitator
  await grantCredits(
    facilitatorUserId,
    'USER',
    rewardAmount,
    `Facilitator Reward for referring ad campaign ${campaignId}`
  );
}

/**
 * Fetches geo-targeted ads for a user based on their location.
 * Returns a density-based number of ads (0 in sparse areas, up to 3 in dense).
 * Falls back to untargeted fetch if no location is provided.
 */
export async function getTargetedAds(
  userLat?: number,
  userLng?: number
): Promise<AdCampaign[]> {
  const db = await getAdminFirestore();

  const snapshot = await db.collection(COLLECTIONS.AD_CAMPAIGNS)
    .where('status', '==', 'active')
    .orderBy('createdAt', 'desc')
    .limit(50) // fetch a reasonable pool
    .get();

  if (snapshot.empty) return [];

  const allActive = snapshot.docs.map(doc => doc.data() as AdCampaign);

  // If no user location, only show nation/world tier ads
  if (userLat == null || userLng == null) {
    const untargeted = allActive.filter(c => c.tier === 'nation' || c.tier === 'world');
    const count = getAdCountFromDensity(untargeted.length);
    return shuffleSample(untargeted, count);
  }

  // Filter campaigns by tier radius
  const eligible = allActive.filter(campaign => {
    const radiusMiles = TIER_RADIUS_MILES[campaign.tier];

    // nation/world: always eligible
    if (radiusMiles === null) return true;

    // Geo tiers require location on the campaign
    if (campaign.latitude == null || campaign.longitude == null) return false;

    const distanceMeters = getDistanceInMeters(
      userLat, userLng,
      campaign.latitude, campaign.longitude
    );
    return distanceMeters <= radiusMiles * MILES_TO_METERS;
  });

  const count = getAdCountFromDensity(eligible.length);
  return shuffleSample(eligible, count);
}

/** Backward-compat wrapper */
export async function getActiveAdCampaigns(): Promise<AdCampaign[]> {
  return getTargetedAds();
}

/**
 * Dynamic pricing: estimates the minimum credit cost for a campaign
 * based on the density of competing ads in the same tier/area.
 *
 * Base cost: 5 credits.
 * Multiplier scales with competing active campaigns:
 *   0 competitors → 1x (5 credits)
 *   1-2 competitors → 1.5x (8 credits)
 *   3-5 competitors → 2x (10 credits)
 *   6-9 competitors → 3x (15 credits)
 *   10+ competitors → 5x (25 credits)
 */
export async function getAdPriceEstimate(
  tier: 'local' | 'town' | 'city' | 'state' | 'nation' | 'world',
  latitude?: number,
  longitude?: number
): Promise<{ minCost: number; competitors: number; multiplier: number }> {
  const BASE_COST = 5;
  const db = await getAdminFirestore();

  const snapshot = await db.collection(COLLECTIONS.AD_CAMPAIGNS)
    .where('status', '==', 'active')
    .limit(50)
    .get();

  if (snapshot.empty) {
    return { minCost: BASE_COST, competitors: 0, multiplier: 1 };
  }

  const allActive = snapshot.docs.map(doc => doc.data() as AdCampaign);
  const radiusMiles = TIER_RADIUS_MILES[tier];

  // Count competitors in the same geographic area
  let competitors: number;
  if (radiusMiles === null || latitude == null || longitude == null) {
    // nation/world or no location: count all campaigns in same tier
    competitors = allActive.filter(c => c.tier === tier).length;
  } else {
    competitors = allActive.filter(c => {
      if (c.latitude == null || c.longitude == null) return false;
      const dist = getDistanceInMeters(latitude, longitude, c.latitude, c.longitude);
      return dist <= radiusMiles * MILES_TO_METERS;
    }).length;
  }

  let multiplier: number;
  if (competitors === 0) multiplier = 1;
  else if (competitors <= 2) multiplier = 1.5;
  else if (competitors <= 5) multiplier = 2;
  else if (competitors <= 9) multiplier = 3;
  else multiplier = 5;

  return {
    minCost: Math.ceil(BASE_COST * multiplier),
    competitors,
    multiplier,
  };
}

/** Randomly sample `count` items from an array. */
function shuffleSample<T>(arr: T[], count: number): T[] {
  if (count >= arr.length) return arr;
  const shuffled = [...arr].sort(() => Math.random() - 0.5);
  return shuffled.slice(0, count);
}

/** ROI metric object for a single ad campaign. */
export interface CampaignROI {
  campaignId: string;
  creditSpent: number;
  impressions: number;
  clicks: number;
  geofenceConversions: number;
  costPerAction: number;
  roi: number;
}

/**
 * Calculates the ROI for a specific ad campaign (Day 39).
 * Aggregates views, clicks, and geofence conversions into a single metric.
 * Uses Firestore count() queries to minimize read costs.
 */
export async function getCampaignROI(campaignId: string): Promise<CampaignROI> {
  const db = await getAdminFirestore();

  const campaignDoc = await db.collection(COLLECTIONS.AD_CAMPAIGNS).doc(campaignId).get();
  if (!campaignDoc.exists) {
    throw new Error(`Campaign ${campaignId} not found.`);
  }

  const campaign = campaignDoc.data() as AdCampaign;
  const creditSpent = campaign.creditCost - (campaign.remainingBudget || 0);

  // Use count() aggregation queries to avoid reading all documents
  const impressionsSnap = await db.collection(COLLECTIONS.AD_CAMPAIGNS)
    .doc(campaignId)
    .collection('impressions')
    .count()
    .get();

  const clicksSnap = await db.collection(COLLECTIONS.AD_CAMPAIGNS)
    .doc(campaignId)
    .collection('clicks')
    .count()
    .get();

  const conversionsSnap = await db.collection(COLLECTIONS.AD_CAMPAIGNS)
    .doc(campaignId)
    .collection('geofence_conversions')
    .count()
    .get();

  const impressions = impressionsSnap.data().count;
  const clicks = clicksSnap.data().count;
  const geofenceConversions = conversionsSnap.data().count;

  const totalActions = clicks + geofenceConversions;
  const costPerAction = totalActions > 0 ? creditSpent / totalActions : 0;
  const roi = creditSpent > 0 ? ((totalActions * 10) / creditSpent) * 100 : 0;

  return {
    campaignId,
    creditSpent,
    impressions,
    clicks,
    geofenceConversions,
    costPerAction: Math.round(costPerAction * 100) / 100,
    roi: Math.round(roi),
  };
}


