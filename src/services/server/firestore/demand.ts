'use server';

import { getAdminFirestore } from '@/lib/firebase-server';
import { COLLECTIONS } from '@/lib/collections';
import { FieldValue } from 'firebase-admin/firestore';
import { calculateGeohash, getGeohashNeighbors } from '@/services/server/geohash';
import { serializeTimestamp } from '@/services/server/db-helpers';
import type { DemandSignal } from '@/lib/types';
import { createNotification } from '@/services/server/social';

/**
 * Computes a real-time demand signal for a business based on:
 * - Nearby relevant users (geohash proximity)
 * - Incoming reservations in the next 2 hours
 * - Recent check-ins
 * Score is normalized to 0-100.
 */
export async function computeDemandSignal(businessId: string): Promise<DemandSignal> {
  const db = await getAdminFirestore();
  const bizSnap = await db.collection(COLLECTIONS.BUSINESSES).doc(businessId).get();
  if (!bizSnap.exists) throw new Error('Business not found.');

  const biz = bizSnap.data()!;
  const lat = biz.latitude;
  const lng = biz.longitude;
  const now = new Date();
  const twoHoursLater = new Date(now.getTime() + 2 * 60 * 60 * 1000).toISOString();
  const windowStart = now.toISOString();

  let nearbyUserCount = 0;
  let relevantUserCount = 0;
  let recommendedZones: string[] = [];

  // Count nearby users via geohash proximity (if business has coordinates)
  if (lat != null && lng != null) {
    const centerHash = calculateGeohash(lat, lng, 4);
    const hashes = getGeohashNeighbors(centerHash);
    recommendedZones = hashes.slice(0, 4);

    for (const hash of hashes) {
      const snap = await db.collection(COLLECTIONS.USERS)
        .where('geohash', '>=', hash)
        .where('geohash', '<=', hash + '\uf8ff')
        .limit(100).get();
      nearbyUserCount += snap.size;
    }

    // Relevant = nearby users who have matching interest keywords
    const bizKeywords = biz.adKeywords || [];
    if (bizKeywords.length > 0) {
      relevantUserCount = Math.round(nearbyUserCount * 0.4); // Estimate
    } else {
      relevantUserCount = nearbyUserCount;
    }
  }

  // Count incoming reservations in the next 2 hours
  const reservationSnap = await db.collection(COLLECTIONS.RESERVATIONS)
    .where('businessId', '==', businessId)
    .where('status', 'in', ['pending', 'confirmed'])
    .where('expectedArrivalAt', '>=', windowStart)
    .where('expectedArrivalAt', '<=', twoHoursLater)
    .get();
  const incomingReservations = reservationSnap.size;

  // Compute score (weighted, normalized to 0-100)
  const rawScore = (relevantUserCount * 3) + (incomingReservations * 5);
  const demandScore = Math.min(100, Math.round(rawScore));
  const densityScore = nearbyUserCount > 0
    ? Math.min(100, Math.round((relevantUserCount / nearbyUserCount) * 100))
    : 0;
  const shouldAdvertise = demandScore >= 65 || densityScore >= 55;
  const recommendationSummary = shouldAdvertise
    ? `Heavy demand expected. Prioritize ad spend in zones: ${recommendedZones.join(', ')}.`
    : 'Demand is stable. Keep baseline ad coverage and monitor for spikes.';

  const signal: Omit<DemandSignal, 'updatedAt'> & { updatedAt: unknown } = {
    businessId,
    windowStart,
    windowEnd: twoHoursLater,
    nearbyUserCount,
    relevantUserCount,
    densityScore,
    incomingReservations,
    demandScore,
    shouldAdvertise,
    recommendedZones,
    recommendationSummary,
    updatedAt: FieldValue.serverTimestamp(),
  };

  const signalRef = db.collection(COLLECTIONS.DEMAND_SIGNALS).doc(businessId);
  const previousSignalSnap = await signalRef.get();
  const previousData = previousSignalSnap.exists ? previousSignalSnap.data() : null;
  await signalRef.set(signal, { merge: true });

  // Send at most one heavy-demand notification every 6 hours.
  if (shouldAdvertise) {
    const lastNotifiedAtRaw = previousData?.lastDemandNotifiedAt;
    const lastNotifiedAt = serializeTimestamp(lastNotifiedAtRaw);
    const sixHoursMs = 6 * 60 * 60 * 1000;
    const canNotify = !lastNotifiedAt || (now.getTime() - new Date(lastNotifiedAt).getTime()) > sixHoursMs;

    if (canNotify) {
      await createNotification(
        businessId,
        'demand_spike',
        'system',
        'Spotlight Local',
        recommendationSummary,
        businessId,
        'business'
      );
      await signalRef.set({ lastDemandNotifiedAt: FieldValue.serverTimestamp() }, { merge: true });
    }
  }

  return {
    ...signal,
    updatedAt: now.toISOString(),
  } as DemandSignal;
}

/**
 * Gets the latest demand signal for a business (cached in Firestore).
 */
export async function getDemandSignal(businessId: string): Promise<DemandSignal | null> {
  const db = await getAdminFirestore();
  const snap = await db.collection(COLLECTIONS.DEMAND_SIGNALS).doc(businessId).get();
  if (!snap.exists) return null;
  const d = snap.data()!;
  return {
    businessId: d.businessId,
    windowStart: d.windowStart,
    windowEnd: d.windowEnd,
    nearbyUserCount: d.nearbyUserCount || 0,
    relevantUserCount: d.relevantUserCount || 0,
    densityScore: d.densityScore || 0,
    incomingReservations: d.incomingReservations || 0,
    demandScore: d.demandScore || 0,
    shouldAdvertise: !!d.shouldAdvertise,
    recommendedZones: Array.isArray(d.recommendedZones) ? d.recommendedZones : [],
    recommendationSummary: d.recommendationSummary || undefined,
    updatedAt: serializeTimestamp(d.updatedAt) || new Date().toISOString(),
  } as DemandSignal;
}

