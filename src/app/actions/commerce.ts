'use server';

import { z } from 'zod';
import { createAdCampaign, rewardFacilitator, getTargetedAds, getAdPriceEstimate } from '@/services/server/commerce/ads';
import { placeOrder, markOrderComplete, markOrderNoShow, OrderItem } from '@/services/server/commerce/orders';
import { verifyIdToken } from '@/lib/server-auth';

const createAdCampaignSchema = z.object({
  idToken: z.string().min(10).max(4096),
  businessId: z.string().min(1).max(128),
  content: z.string().min(1).max(2000),
  creditCost: z.number().finite().int().min(0).max(1_000_000),
  tier: z.enum(['local', 'town', 'city', 'state', 'nation', 'world']),
  latitude: z.number().finite().min(-90).max(90).optional(),
  longitude: z.number().finite().min(-180).max(180).optional(),
  city: z.string().max(128).optional(),
  state: z.string().max(128).optional(),
});

// Create an Ad Campaign using business credits
export async function createAdCampaignAction(
  idToken: string,
  businessId: string,
  content: string,
  creditCost: number,
  tier: 'local' | 'town' | 'city' | 'state' | 'nation' | 'world',
  latitude?: number,
  longitude?: number,
  city?: string,
  state?: string
) {
  const parsed = createAdCampaignSchema.safeParse({
    idToken, businessId, content, creditCost, tier, latitude, longitude, city, state,
  });
  if (!parsed.success) {
    return { success: false as const, error: `Invalid input: ${parsed.error.issues.map(i => i.message).join('; ')}` };
  }
  try {
    await verifyIdToken(parsed.data.idToken);
    const campaign = await createAdCampaign(
      parsed.data.businessId,
      parsed.data.content,
      parsed.data.creditCost,
      parsed.data.tier,
      parsed.data.latitude,
      parsed.data.longitude,
      parsed.data.city,
      parsed.data.state,
    );
    return { success: true, campaign };
  } catch (error: unknown) {
    console.error('Error creating ad campaign:', error);
    return { success: false, error: error instanceof Error ? error.message : 'Unknown error' };
  }
}

// Reward a user for facilitating a connection or sharing an ad
export async function rewardFacilitatorAction(idToken: string, facilitatorUserId: string, campaignId: string) {
  try {
    await verifyIdToken(idToken);
    await rewardFacilitator(facilitatorUserId, campaignId);
    return { success: true };
  } catch (error: unknown) {
    console.error('Error rewarding facilitator:', error);
    return { success: false, error: error instanceof Error ? error.message : 'Unknown error' };
  }
}

// Place an order
export async function placeOrderAction(
  idToken: string,
  userId: string,
  businessId: string,
  items: OrderItem[],
  paymentMethod: 'in-person' | 'in-app',
  originUrl?: string
) {
  try {
    await verifyIdToken(idToken);
    const result = await placeOrder(userId, businessId, items, paymentMethod, originUrl);
    return { success: true, ...result };
  } catch (error: unknown) {
    console.error('Error placing order:', error);
    return { success: false, error: error instanceof Error ? error.message : 'Unknown error' };
  }
}

// Complete an order
export async function completeOrderAction(idToken: string, orderId: string, businessId: string) {
  try {
    await verifyIdToken(idToken);
    await markOrderComplete(orderId, businessId);
    return { success: true };
  } catch (error: unknown) {
    console.error('Error completing order:', error);
    return { success: false, error: error instanceof Error ? error.message : 'Unknown error' };
  }
}

// Mark order as no-show
export async function noShowOrderAction(idToken: string, orderId: string, businessId: string) {
  try {
    await verifyIdToken(idToken);
    await markOrderNoShow(orderId, businessId);
    return { success: true };
  } catch (error: unknown) {
    console.error('Error marking order as no-show:', error);
    return { success: false, error: error instanceof Error ? error.message : 'Unknown error' };
  }
}

export async function getActiveAdCampaignsAction(lat?: number, lng?: number) {
  try {
    const campaigns = await getTargetedAds(lat, lng);
    return { success: true, campaigns };
  } catch (error: unknown) {
    console.error('Error fetching ad campaigns:', error);
    return { success: false, error: error instanceof Error ? error.message : 'Unknown error', campaigns: [] };
  }
}

export async function getAdPriceEstimateAction(
  tier: 'local' | 'town' | 'city' | 'state' | 'nation' | 'world',
  latitude?: number,
  longitude?: number
) {
  try {
    const estimate = await getAdPriceEstimate(tier, latitude, longitude);
    return { success: true, ...estimate };
  } catch (error: unknown) {
    console.error('Error estimating ad price:', error);
    return { success: false, minCost: 5, competitors: 0, multiplier: 1, error: error instanceof Error ? error.message : 'Unknown error' };
  }
}

import { createPulseDeal, claimPulseDeal, redeemPulseDeal } from '@/services/server/commerce/pulse-deals';

export async function getActivePulseDealsByVibeAction(vibe: string, lat?: number, lng?: number) {
  try {
    const { getActivePulseDealsByVibe } = await import('@/services/server/commerce/pulse-deals');
    const deals = await getActivePulseDealsByVibe(vibe, lat, lng);
    return { success: true, deals };
  } catch (error: unknown) {
    console.error('Error fetching active pulse deals:', error);
    return { success: false, error: error instanceof Error ? error.message : 'Unknown error', deals: [] };
  }
}

export async function createPulseDealAction(
  idToken: string,
  businessId: string,
  title: string,
  description: string,
  targetVibe: string,
  maxRedemptions: number
) {
  try {
    await verifyIdToken(idToken);
    const deal = await createPulseDeal(businessId, title, description, targetVibe, maxRedemptions);
    return { success: true, deal };
  } catch (error: unknown) {
    console.error('Error creating pulse deal:', error);
    return { success: false, error: error instanceof Error ? error.message : 'Unknown error' };
  }
}

export async function claimPulseDealAction(idToken: string, userId: string, dealId: string) {
  try {
    await verifyIdToken(idToken);
    const claim = await claimPulseDeal(userId, dealId);
    return { success: true, claim };
  } catch (error: unknown) {
    console.error('Error claiming pulse deal:', error);
    return { success: false, error: error instanceof Error ? error.message : 'Unknown error' };
  }
}

export async function redeemPulseDealAction(idToken: string, claimId: string) {
  try {
    await verifyIdToken(idToken);
    await redeemPulseDeal(claimId);
    return { success: true };
  } catch (error: unknown) {
    console.error('Error redeeming pulse deal:', error);
    return { success: false, error: error instanceof Error ? error.message : 'Unknown error' };
  }
}

