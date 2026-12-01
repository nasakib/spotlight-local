import { NextResponse } from 'next/server';
import { getAdminFirestore } from '@/lib/firebase-server';
import { getServerCache, setServerCache } from '@/lib/server-cache';
import { ApiError, apiErrorResponse, enforceRateLimit, requireUid } from '@/lib/http/api-guard';
import { createLogger } from '@/lib/logger';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const log = createLogger('geocode-cache');

export async function GET(request: Request) {
  try {
    const uid = await requireUid(request);
    enforceRateLimit(`geocode:${uid}`, 120, 60_000);

    const { searchParams } = new URL(request.url);
    const raw = searchParams.get('address') || '';
    const address = raw.trim().slice(0, 200);

    if (!address) {
      throw new ApiError(400, 'Address is required.');
    }

    const cacheKey = `geocode:${address.toLowerCase()}`;

    try {
      // 1. Check Unified Server Cache
      const cached = await getServerCache<{ lat: number; lng: number }>(cacheKey);
      if (cached) {
        return NextResponse.json(cached, { status: 200 });
      }

      // 2. Fallback: query Firestore for an event with this address to find its lat/lng
      const db = await getAdminFirestore();
      const eventsRef = db.collection('events');
      const snapshot = await eventsRef.where('venue', '==', address).limit(1).get();

      let eventData = null;
      if (!snapshot.empty) {
        eventData = snapshot.docs[0].data();
      } else {
        const snapshot2 = await eventsRef.where('location', '==', address).limit(1).get();
        if (!snapshot2.empty) {
          eventData = snapshot2.docs[0].data();
        }
      }

      if (eventData && eventData.lat != null && eventData.lng != null) {
        const coords = { lat: eventData.lat, lng: eventData.lng };
        // Cache the result for 24 hours (86400 seconds)
        await setServerCache(cacheKey, coords, 86400);
        return NextResponse.json(coords, { status: 200 });
      }

      return NextResponse.json({ error: 'Not found' }, { status: 404 });
    } catch (error) {
      log.error('geocode cache lookup failed', error);
      return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
    }
  } catch (error: unknown) {
    return apiErrorResponse(error);
  }
}
