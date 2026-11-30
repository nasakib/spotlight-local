
'use server';

import { Client } from '@googlemaps/google-maps-services-js';
import { withCache } from '@/lib/cache';

const GOOGLE_MAPS_API_KEY = process.env.GOOGLE_MAPS_API_KEY || process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY;

/**
 * Searches for places using Google Maps Text Search.
 * Optimized for quick "Tag Spot" functionality.
 */
export async function searchPlaces(query: string) {
  if (!query || query.length < 2) return [];
  if (!GOOGLE_MAPS_API_KEY) {
    throw new Error('GOOGLE_MAPS_API_KEY is not configured');
  }

  const client = new Client({});
  
  return withCache(`searchPlaces:${query}`, 5 * 60 * 1000, async () => {
    try {
      const response = await client.textSearch({
        params: {
          query,
          key: GOOGLE_MAPS_API_KEY,
        },
      });

      return response.data.results.map(result => ({
        placeId: result.place_id,
        name: result.name,
        address: result.formatted_address,
        latitude: result.geometry?.location.lat,
        longitude: result.geometry?.location.lng,
      }));
    } catch (error) {
      console.error('Error searching places:', error);
      return [];
    }
  });
}

