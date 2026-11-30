import { describe, expect, it, beforeEach, vi } from 'vitest';
import { getAdAnalytics } from '@/services/analytics';
import { getAdPricing } from '@/services/pricing';
import { clearCache } from '@/lib/cache';
import { getAdminFirestore } from '@/lib/firebase-server';
import { COLLECTIONS, SUBCOLLECTIONS } from '@/lib/collections';

describe('services analytics', () => {
  beforeEach(() => {
    clearCache();
    vi.clearAllMocks();
  });

  it('calculates business analytics with deterministic output from business data', async () => {
    vi.setSystemTime(new Date('2024-03-04T00:00:00Z'));

    const businessDoc = {
      exists: true,
      data: () => ({
        ownerId: 'owner-1',
        adCredits: 240,
        incentives: [
          { id: 'i1', isActive: true },
          { id: 'i2', isActive: false },
        ],
      }),
    };
    const inventorySnapshot = { size: 3 };
    const transactionsSnapshot = {
      docs: [
        {
          data: () => ({
            status: 'completed',
            amount: 45,
            creditsGranted: 500,
            completedAt: '2024-03-03T15:00:00Z',
          }),
        },
        {
          data: () => ({
            status: 'completed',
            amount: 10,
            creditsGranted: 100,
            completedAt: '2024-02-25T12:00:00Z',
          }),
        },
        {
          data: () => ({
            status: 'failed',
            amount: 99,
            creditsGranted: 1200,
            completedAt: '2024-03-04T12:00:00Z',
          }),
        },
      ],
    };

    const businessRef = {
      get: vi.fn().mockResolvedValue(businessDoc),
      collection: vi.fn((collectionName: string) => {
        if (collectionName === SUBCOLLECTIONS.INVENTORY) {
          return {
            get: vi.fn().mockResolvedValue(inventorySnapshot),
          };
        }

        throw new Error(`Unexpected business subcollection: ${collectionName}`);
      }),
    };

    const db = {
      collection: vi.fn((collectionName: string) => {
        if (collectionName === COLLECTIONS.BUSINESSES) {
          return {
            doc: vi.fn().mockReturnValue(businessRef),
          };
        }

        if (collectionName === COLLECTIONS.TRANSACTIONS) {
          return {
            where: vi.fn().mockReturnValue({
              get: vi.fn().mockResolvedValue(transactionsSnapshot),
            }),
          };
        }

        throw new Error(`Unexpected collection: ${collectionName}`);
      }),
    };

    vi.mocked(getAdminFirestore).mockResolvedValue(db as never);

    const analytics = await getAdAnalytics('owner-1', 'business-1');

    expect(analytics.timeSeries).toHaveLength(14);
    analytics.timeSeries.forEach((day) => {
      expect(day.impressions).toBeGreaterThanOrEqual(0);
      expect(day.clicks).toBeGreaterThanOrEqual(0);
      expect(day.date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    });

    expect(analytics.summary.totalImpressions).toBeGreaterThan(0);
    expect(analytics.summary.totalClicks).toBeGreaterThanOrEqual(0);
    expect(analytics.summary.ctr).toBeGreaterThan(0);
    expect(analytics.summary.totalSpend).toBe(55);
    expect(analytics.summary.completedTransactions).toBe(2);
    expect(analytics.summary.activeIncentives).toBe(1);
    expect(analytics.summary.inventoryItems).toBe(3);
    expect(analytics.summary.isEstimated).toBe(true);

    const repeatAnalytics = await getAdAnalytics('owner-1', 'business-1');
    expect(repeatAnalytics).toEqual(analytics);
  });

  it('returns the flat ad pricing amount', async () => {
    await expect(getAdPricing()).resolves.toBe(2500);
  });
});

