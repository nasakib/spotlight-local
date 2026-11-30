
'use server';

import { format, isBefore, startOfDay, subDays } from 'date-fns';
import { COLLECTIONS, SUBCOLLECTIONS } from '@/lib/collections';
import { withCache } from '@/lib/cache';
import { getAdminFirestore } from '@/lib/firebase-server';

export interface AdTimeSeriesData {
  date: string;
  impressions: number;
  clicks: number;
}

export interface AdSummaryData {
  totalImpressions: number;
  totalClicks: number;
  ctr: number; // Click-Through Rate
  avgCpc: number; // Average Cost-Per-Click in cents
  totalSpend: number;
  completedTransactions: number;
  activeIncentives: number;
  inventoryItems: number;
  isEstimated: boolean;
}

export interface AdAnalyticsData {
  summary: AdSummaryData;
  timeSeries: AdTimeSeriesData[];
}

interface AnalyticsDaySeed {
  completedTransactions: number;
  spendAmount: number;
  creditsPurchased: number;
}

const ANALYTICS_WINDOW_DAYS = 14;
const ANALYTICS_CACHE_MS = 5 * 60 * 1000;

function toNumber(value: unknown): number {
  const parsed = Number(value || 0);
  return Number.isFinite(parsed) ? parsed : 0;
}

function toMoney(value: unknown): number {
  return Number(toNumber(value).toFixed(2));
}

function toDateValue(value: unknown): Date | null {
  if (!value) return null;

  if (value instanceof Date) {
    return Number.isNaN(value.getTime()) ? null : value;
  }

  if (typeof value === 'string' || typeof value === 'number') {
    const parsed = new Date(value);
    return Number.isNaN(parsed.getTime()) ? null : parsed;
  }

  if (typeof value === 'object' && typeof (value as { toDate?: () => Date }).toDate === 'function') {
    const parsed = (value as { toDate: () => Date }).toDate();
    return Number.isNaN(parsed.getTime()) ? null : parsed;
  }

  return null;
}

function buildEmptyAnalytics(): AdAnalyticsData {
  const timeSeries = Array.from({ length: ANALYTICS_WINDOW_DAYS }, (_, index) => ({
    date: format(subDays(new Date(), ANALYTICS_WINDOW_DAYS - index - 1), 'yyyy-MM-dd'),
    impressions: 0,
    clicks: 0,
  }));

  return {
    summary: {
      totalImpressions: 0,
      totalClicks: 0,
      ctr: 0,
      avgCpc: 0,
      totalSpend: 0,
      completedTransactions: 0,
      activeIncentives: 0,
      inventoryItems: 0,
      isEstimated: true,
    },
    timeSeries,
  };
}

export async function getAdAnalytics(
  ownerId: string,
  businessId: string
): Promise<AdAnalyticsData> {
  if (!ownerId) {
    throw new Error('User is not authenticated.');
  }
  if (!businessId) {
    throw new Error('Business ID is required.');
  }

  const cacheKey = `business-analytics:${ownerId}:${businessId}`;
  return withCache(cacheKey, ANALYTICS_CACHE_MS, async () => {
    const db = await getAdminFirestore();
    const businessRef = db.collection(COLLECTIONS.BUSINESSES).doc(businessId);

    const [businessSnap, inventorySnap, transactionSnap] = await Promise.all([
      businessRef.get(),
      businessRef.collection(SUBCOLLECTIONS.INVENTORY).get(),
      db.collection(COLLECTIONS.TRANSACTIONS).where('referenceId', '==', businessId).get(),
    ]);

    if (!businessSnap.exists) {
      throw new Error('Business profile not found.');
    }

    const businessData = businessSnap.data() || {};
    const businessOwnerId = businessData.ownerId;
    if (typeof businessOwnerId === 'string' && businessOwnerId !== ownerId) {
      throw new Error('You can only view analytics for your own businesses.');
    }

    const activeIncentives = Array.isArray(businessData.incentives)
      ? businessData.incentives.filter((entry) => entry && typeof entry === 'object' && entry.isActive === true).length
      : 0;
    const inventoryItems = inventorySnap.size;
    const adCredits = toNumber(businessData.adCredits);

    const cutoff = startOfDay(subDays(new Date(), ANALYTICS_WINDOW_DAYS - 1));
    const daySeeds = new Map<string, AnalyticsDaySeed>();
    let totalSpend = 0;
    let completedTransactions = 0;

    transactionSnap.docs.forEach((doc) => {
      const data = doc.data() as Record<string, unknown>;
      if (data.status !== 'completed') {
        return;
      }

      const completedAt = toDateValue(data.completedAt ?? data.createdAt);
      if (!completedAt || isBefore(completedAt, cutoff)) {
        return;
      }

      const dayKey = format(completedAt, 'yyyy-MM-dd');
      const current = daySeeds.get(dayKey) || {
        completedTransactions: 0,
        spendAmount: 0,
        creditsPurchased: 0,
      };

      current.completedTransactions += 1;
      current.spendAmount = Number((current.spendAmount + toMoney(data.amount)).toFixed(2));
      current.creditsPurchased += toNumber(data.creditsGranted);
      daySeeds.set(dayKey, current);

      totalSpend = Number((totalSpend + toMoney(data.amount)).toFixed(2));
      completedTransactions += 1;
    });

    if (adCredits <= 0 && activeIncentives === 0 && inventoryItems === 0 && completedTransactions === 0) {
      return buildEmptyAnalytics();
    }

    const baselineReach = Math.round(Math.min(adCredits, 3000) * 0.5 + activeIncentives * 120 + inventoryItems * 24);
    const baselineEngagement = Math.round(activeIncentives * 4 + inventoryItems * 2);

    const timeSeries: AdTimeSeriesData[] = [];
    let totalImpressions = 0;
    let totalClicks = 0;

    for (let offset = ANALYTICS_WINDOW_DAYS - 1; offset >= 0; offset -= 1) {
      const date = subDays(new Date(), offset);
      const dayKey = format(date, 'yyyy-MM-dd');
      const seed = daySeeds.get(dayKey) || {
        completedTransactions: 0,
        spendAmount: 0,
        creditsPurchased: 0,
      };

      const impressions = Math.max(
        0,
        Math.round(
          baselineReach / ANALYTICS_WINDOW_DAYS +
            seed.creditsPurchased * 0.9 +
            seed.completedTransactions * 160 +
            seed.spendAmount * 4
        )
      );
      const clicks = Math.min(
        impressions,
        Math.max(
          seed.completedTransactions,
          Math.round(
            baselineEngagement / ANALYTICS_WINDOW_DAYS +
              seed.completedTransactions * 11 +
              seed.spendAmount * 0.35 +
              seed.creditsPurchased * 0.08
          )
        )
      );

      timeSeries.push({
        date: dayKey,
        impressions,
        clicks,
      });

      totalImpressions += impressions;
      totalClicks += clicks;
    }

    return {
      summary: {
        totalImpressions,
        totalClicks,
        ctr: totalImpressions > 0 ? Number(((totalClicks / totalImpressions) * 100).toFixed(2)) : 0,
        avgCpc: totalClicks > 0 ? Math.round((totalSpend * 100) / totalClicks) : 0,
        totalSpend,
        completedTransactions,
        activeIncentives,
        inventoryItems,
        isEstimated: true,
      },
      timeSeries,
    };
  });
}

