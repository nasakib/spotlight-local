
'use server';
import 'server-only';

import { z } from 'zod';
import {
  Client,
  Place,
  PlaceReview,
} from '@googlemaps/google-maps-services-js';
import type { TextSearchResponse, GeocodeResponse, LatLngLiteral } from '@googlemaps/google-maps-services-js';
import type { Establishment, SearchAndSelectBestEstablishmentInput } from '@/lib/types';
import { withCache } from '@/lib/cache';
import { ai, GEMINI_FLASH_MODEL } from '@/ai/genkit';
import { sanitizeForAI } from '@/shared/utils';

const GOOGLE_MAPS_API_KEY =
  process.env.GOOGLE_MAPS_API_KEY || process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY;
const NO_REVIEWS_MESSAGE = 'No reviews available to summarize.';
const REVIEW_SUMMARY_FALLBACK = '';

const isLatLng = (str: string) => {
  if (!str) return false;
  const regex =
    /^-?([1-8]?\d(\.\d+)?|90(\.0+)?),\s*-?(180(\.0+)?|((1[0-7]\d)|([1-9]?\d))(\.\d+)?)$/;
  return regex.test(str.replace(/\s/g, ''));
};

function getDistance(
  start: { lat: number; lng: number },
  end: { lat: number; lng: number }
): number {
  const R = 3959; // Radius of the Earth in miles
  const rlat1 = start.lat * (Math.PI / 180);
  const rlat2 = end.lat * (Math.PI / 180);
  const difflat = rlat2 - rlat1;
  const difflon = (end.lng - start.lng) * (Math.PI / 180);

  const d =
    2 *
    R *
    Math.asin(
      Math.sqrt(
        Math.sin(difflat / 2) * Math.sin(difflat / 2) +
          Math.cos(rlat1) *
            Math.cos(rlat2) *
            Math.sin(difflon / 2) *
            Math.sin(difflon / 2)
      )
    );
  return d;
}

const summarizeReviewsPrompt = ai.definePrompt({
  name: 'summarizeSingleReviewPrompt',
  model: GEMINI_FLASH_MODEL,
  input: { schema: z.object({ name: z.string(), reviewData: z.string() }) },
  output: { schema: z.object({ summary: z.string() }) },
  prompt: `You are a helpful local guide assistant. You have been given review data for a place called "{{name}}". Write a concise, engaging, and helpful summary based on the provided "reviewData".

            Here are the reviews:
            ---
            {{{reviewData}}}
            ---
            
            Your task is to return a single JSON object with a "summary" key. Do not wrap the JSON in markdown.`,
});


export async function summarizePlaceFlow(
  place: { name: string; reviewData?: string }
): Promise<string> {
  if (!place.reviewData || place.reviewData.trim() === '') {
    return NO_REVIEWS_MESSAGE;
  }
  
  const cacheKey = `summary-v2:${place.name}`;
  try {
    return await withCache(cacheKey, 10 * 60 * 1000, async () => {
      const truncatedReviewData = sanitizeForAI(place.reviewData!).substring(0, 8000);

      const { output } = await summarizeReviewsPrompt({
        name: place.name,
        reviewData: truncatedReviewData,
      });

      if (!output || !output.summary) {
        throw new Error('AI summarization failed to return valid data.');
      }
      
      return output.summary;
    });
  } catch (error) {
    console.error('[AI] Failed to summarize reviews for %s', place.name, error);
    return REVIEW_SUMMARY_FALLBACK;
  }
}




export async function searchGoogleMaps(
  input: SearchAndSelectBestEstablishmentInput,
  skipSummaries: boolean = false
): Promise<Establishment[]> {
  const { placeType, locationQuery, distance } = input;
  const googleMapsClient = new Client({});

  // Public key strictly used for photo URLs and other client-visible requests.
  const apiKeyForPhotos = process.env.NEXT_PUBLIC_GOOGLE_API_KEY;

  if (!GOOGLE_MAPS_API_KEY) {
    throw new Error(
      'The GOOGLE_MAPS_API_KEY environment variable is not configured. Please add it to your .env file.'
    );
  }

  if (!apiKeyForPhotos) {
    throw new Error(
      'The NEXT_PUBLIC_GOOGLE_API_KEY environment variable is not configured. Please add it to your .env file.'
    );
  }

  let location: { latitude: number; longitude: number };

  try {
    if (isLatLng(locationQuery)) {
      const [lat, lng] = locationQuery.split(',').map(parseFloat);
      location = { latitude: lat, longitude: lng };
    } else {
      const geocodeResponse: GeocodeResponse = await googleMapsClient.geocode({
        params: { address: locationQuery, key: GOOGLE_MAPS_API_KEY },
      });
      if (geocodeResponse.data.results.length === 0) {
        throw new Error(`Could not find a location for "${locationQuery}".`);
      }
      const { lat, lng } = geocodeResponse.data.results[0].geometry.location;
      location = { latitude: lat, longitude: lng };
    }
  } catch (e: unknown) {
    let errorMessage =
      (e as { response?: { data?: { error_message?: string } } }).response?.data?.error_message ||
      (e as Error).message ||
      'Failed to geocode the provided location.';
    if (String(errorMessage).includes('API key not valid')) {
      errorMessage =
        'The provided `GOOGLE_MAPS_API_KEY` is invalid. Please check your .env file.';
    }
    if (String(errorMessage).includes('Geocoding API is not enabled')) {
      errorMessage =
        'The Geocoding API is not enabled for your Google Cloud project. Please enable it to search by address.';
    }
    throw new Error(errorMessage);
  }

  const cacheKey = `places-summarized:${placeType}:${location.latitude},${location.longitude}:${distance}`;
  
  return withCache(cacheKey, 10 * 60 * 1000, async () => {
    let searchResponse: TextSearchResponse;
    let requireOpenNow = true;
    try {
      const radiusInMeters = distance * 1609.34;
      searchResponse = await googleMapsClient.textSearch({
        params: { 
          query: placeType, 
          location, 
          radius: radiusInMeters, 
          opennow: true,
          key: GOOGLE_MAPS_API_KEY // textSearch also needs the key for server-side.
        },
      });
    } catch (e: unknown) {
      let errorMessage =
        (e as { response?: { data?: { error_message?: string } } }).response?.data?.error_message || 'Failed to search for places.';
      if (String(errorMessage).includes('API key not valid')) {
        errorMessage =
          'The provided `GOOGLE_MAPS_API_KEY` is invalid. Please check your .env file.';
      }
      if (String(errorMessage).includes('Places API is not enabled')) {
        errorMessage =
          'The Places API is not enabled for your Google Cloud project. Please enable it to search for spots.';
      }
      throw new Error(errorMessage);
    }

    if (!searchResponse.data.results || searchResponse.data.results.length === 0) {
      requireOpenNow = false;
      const radiusInMeters = distance * 1609.34;
      searchResponse = await googleMapsClient.textSearch({
        params: { 
          query: placeType, 
          location, 
          radius: radiusInMeters, 
          key: GOOGLE_MAPS_API_KEY,
        },
      });
    }
    
    if (searchResponse.data.results) {
      const places = searchResponse.data.results;

      const detailedPlacesPromises = places.slice(0, 10).map(async (place: Place, index: number) => {
        if (!place.place_id || !place.geometry || !place.geometry.location)
          return null;

        const placeDistance = getDistance(
          { lat: location.latitude, lng: location.longitude },
          place.geometry.location
        );
        if (placeDistance > distance) return null;

        let placeDetails;
        try {
          const detailsResponse = await googleMapsClient.placeDetails({
            params: {
              place_id: place.place_id,
              fields: [
                'name',
                'formatted_address',
                'rating',
                'reviews',
                'geometry',
                'place_id',
                'photos',
                'user_ratings_total',
                'price_level',
                'opening_hours',
                'current_opening_hours',
                'business_status',
              ],
              key: GOOGLE_MAPS_API_KEY, // placeDetails also needs the key for server-side.
            },
          });
          placeDetails = detailsResponse.data.result;
          if (!placeDetails) return null;
        } catch {
          return null;
        }

        const reviewData = (placeDetails.reviews || [])
          .map((review: PlaceReview) => review.text)
          .join('\n---\n');

        const summary =
          (!skipSummaries && index < 3)
            ? await summarizePlaceFlow({ name: place.name || 'this place', reviewData })
            : placeDetails.editorial_summary?.overview || REVIEW_SUMMARY_FALLBACK;

        const openingHours =
          placeDetails.current_opening_hours || placeDetails.opening_hours;
        const isOpenNow = openingHours?.open_now ?? null;
        if (requireOpenNow && isOpenNow === false) {
          return null;
        }

        const photoUrls = (placeDetails.photos || [])
          .slice(0, 5)
          .map(
            (photo) =>
              `https://maps.googleapis.com/maps/api/place/photo?maxwidth=400&photoreference=${photo.photo_reference}&key=${apiKeyForPhotos}`
          );
        if (photoUrls.length === 0)
          photoUrls.push(`https://placehold.co/600x400.png`);

        return {
          name: place.name || 'Unnamed Place',
          description: summary,
          rating: place.rating || 0,
          address: place.formatted_address || 'Address not available',
          reviewData,
          distance: placeDistance,
          location: place.geometry?.location as LatLngLiteral,
          placeId: place.place_id,
          photoUrls,
          userRatingsTotal: placeDetails.user_ratings_total || 0,
          priceLevel: placeDetails.price_level,
          isOpenNow: isOpenNow ?? undefined,
          openingHoursText: openingHours?.weekday_text?.join('\n'),
        };
      });

      const detailedPlaces = await Promise.all(detailedPlacesPromises);
      const validResults = detailedPlaces.filter(p => p !== null) as Establishment[];

      // Sort by distance to prioritize closer results
      validResults.sort((a, b) => a.distance - b.distance);

      if (requireOpenNow && validResults.length === 0) {
        throw new Error('No open places were found right now. Try broadening your search or checking back later.');
      }

      return validResults;
    }
    
    return [];
  });
}

