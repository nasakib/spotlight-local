import { onSchedule } from 'firebase-functions/v2/scheduler';
import { getFirestore, FieldValue } from 'firebase-admin/firestore';
import { logger } from 'firebase-functions';

/**
 * Nightly demand signal aggregation cron (Day 29).
 * Runs at 3:00 AM UTC daily.
 *
 * Reads raw demand_signals documents and aggregates them into
 * city-level "local_trends" summaries grouped by geohash prefix (4-char).
 *
 * The aggregated data powers the Local Metrics Visualizer and Babel Forge exports.
 */
export const aggregateDemandSignals = onSchedule(
  {
    schedule: '0 3 * * *', // 3:00 AM UTC daily
    region: 'us-central1',
    memory: '512MiB',
    timeoutSeconds: 300,
  },
  async () => {
    const db = getFirestore();
    const now = new Date();
    const yesterday = new Date(now);
    yesterday.setDate(yesterday.getDate() - 1);

    logger.info('aggregateDemandSignals: starting', {
      period: yesterday.toISOString().split('T')[0],
    });

    // 1. Read all demand_signals docs updated in the last 24 hours
    const signalsSnap = await db
      .collection('demand_signals')
      .where('updatedAt', '>=', yesterday)
      .get();

    if (signalsSnap.empty) {
      logger.info('aggregateDemandSignals: no signals to process');
      return;
    }

    // 2. Aggregate by city-level geohash prefix (first 4 chars)
    const aggregates: Record<string, {
      totalSearches: number;
      totalClicks: number;
      totalImpressions: number;
      uniqueUsers: Set<string>;
      cities: Set<string>;
    }> = {};

    signalsSnap.forEach(doc => {
      const data = doc.data();
      const geohash: string = data.geohash || '';
      const prefix = geohash.substring(0, 4) || 'unknown';

      if (!aggregates[prefix]) {
        aggregates[prefix] = {
          totalSearches: 0,
          totalClicks: 0,
          totalImpressions: 0,
          uniqueUsers: new Set(),
          cities: new Set(),
        };
      }

      const agg = aggregates[prefix];
      agg.totalSearches += data.searchCount || 0;
      agg.totalClicks += data.clickCount || 0;
      agg.totalImpressions += data.impressionCount || 0;

      if (data.userId) agg.uniqueUsers.add(data.userId);
      if (data.city) agg.cities.add(data.city);
    });

    // 3. Write aggregated "local_trends" documents
    const batch = db.batch();
    const dateKey = yesterday.toISOString().split('T')[0]; // e.g., "2026-05-01"

    for (const [geohashPrefix, agg] of Object.entries(aggregates)) {
      const trendRef = db.collection('local_trends').doc(`${geohashPrefix}_${dateKey}`);
      batch.set(trendRef, {
        geohashPrefix,
        date: dateKey,
        totalSearches: agg.totalSearches,
        totalClicks: agg.totalClicks,
        totalImpressions: agg.totalImpressions,
        uniqueUserCount: agg.uniqueUsers.size,
        cities: Array.from(agg.cities),
        aggregatedAt: FieldValue.serverTimestamp(),
      }, { merge: true });
    }

    await batch.commit();
    logger.info('aggregateDemandSignals: complete', {
      geohashRegions: Object.keys(aggregates).length,
      totalDocs: signalsSnap.size,
    });
  }
);
