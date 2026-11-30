import { NextResponse } from 'next/server';
import { getAdminFirestore } from '@/lib/firebase-server';
import { getServerCache, setServerCache } from '@/lib/server-cache';

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const address = searchParams.get('address');

  if (!address) {
    return NextResponse.json({ error: 'Address is required' }, { status: 400 });
  }

  const cacheKey = `geocode:${address.toLowerCase().trim()}`;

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
    console.error('Error in geocodeCache:', error);
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
  }
}

