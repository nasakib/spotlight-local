import { NextRequest, NextResponse } from 'next/server';
import { getAdminFirestore } from '@/lib/firebase-server';
import { clientIp, enforceRateLimit } from '@/lib/http/api-guard';

const BABEL_FORGE_API_KEY = process.env.BABEL_FORGE_API_KEY;

/**
 * GET /api/babel-forge
 *
 * Secure REST endpoint for the Babel Forge research integration (Day 34).
 * Authenticates via a specialized API key in the Authorization header.
 * Returns anonymized, aggregated local trend data from the `local_trends` collection.
 *
 * Query params:
 * - days: number of days to look back (default: 7, max: 30)
 * - geohash: optional geohash prefix filter
 */
export async function GET(request: NextRequest) {
  try {
    enforceRateLimit(`babel-forge:${clientIp(request)}`, 60, 60_000);
  } catch {
    return NextResponse.json({ error: 'Too many requests. Try again shortly.' }, { status: 429 });
  }
  // 1. API Key authentication
  const authHeader = request.headers.get('Authorization');
  const providedKey = authHeader?.replace('Bearer ', '');

  if (!BABEL_FORGE_API_KEY || !providedKey || providedKey !== BABEL_FORGE_API_KEY) {
    return NextResponse.json(
      { error: 'Unauthorized. Provide a valid API key in the Authorization header.' },
      { status: 401 }
    );
  }

  try {
    const { searchParams } = new URL(request.url);
    const days = Math.min(Number(searchParams.get('days')) || 7, 30);
    const geohashFilter = searchParams.get('geohash') || null;

    const db = await getAdminFirestore();

    // Calculate the date range
    const startDate = new Date();
    startDate.setDate(startDate.getDate() - days);
    const startDateStr = startDate.toISOString().split('T')[0];

    // Query local_trends
    let query = db.collection('local_trends')
      .where('date', '>=', startDateStr)
      .orderBy('date', 'desc');

    if (geohashFilter) {
      query = query.where('geohashPrefix', '==', geohashFilter);
    }

    const snapshot = await query.limit(500).get();

    // Map to anonymized output (no user IDs, no PII)
    const trends = snapshot.docs.map(doc => {
      const data = doc.data();
      return {
        geohashPrefix: data.geohashPrefix,
        date: data.date,
        totalSearches: data.totalSearches || 0,
        totalClicks: data.totalClicks || 0,
        totalImpressions: data.totalImpressions || 0,
        uniqueUserCount: data.uniqueUserCount || 0,
        cities: data.cities || [],
      };
    });

    return NextResponse.json({
      period: { start: startDateStr, days },
      recordCount: trends.length,
      trends,
    });
  } catch (error) {
    console.error('[BabelForge] Export error:', error);
    return NextResponse.json(
      { error: 'Internal server error.' },
      { status: 500 }
    );
  }
}

