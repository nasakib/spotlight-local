'use server';

import { getServerCache, setServerCache } from '@/lib/server-cache';
import { getLocalShoutouts } from './shoutouts';

/**
 * Edge-cached retrieval of local shoutouts using our unified server cache.
 * This prevents massive Firestore read spikes in high-density areas.
 */
export async function getCachedShoutouts(geohash: string) {
  const cacheKey = `shoutouts:feed:${geohash}`;
  
  try {
    // 1. Try Cache
    const cached = await getServerCache(cacheKey);
    if (cached) {
      return cached;
    }

    // 2. Fallback to Firestore (Server-Side Execution)
    const freshData = await getLocalShoutouts(geohash);
    
    // 3. Set Cache with short TTL (e.g., 60 seconds)
    // In high-density apps, caching for even 60s reduces DB load exponentially.
    await setServerCache(cacheKey, freshData, 60);
    
    return freshData;
  } catch (error) {
    // Graceful fallback to Firestore if Cache fails
    console.error("Server Cache Error:", error);
    return getLocalShoutouts(geohash);
  }
}

