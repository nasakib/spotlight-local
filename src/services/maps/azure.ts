import type { Establishment, SearchAndSelectBestEstablishmentInput } from '@/lib/types';
import { findPlaceImage } from '@/lib/place-images';

// Azure Maps place search.
//
// Same contract as the Google and OSM providers. Azure Maps has good POI and
// address coverage, but - like OSM - it does not provide review text, star
// ratings or place photos, so descriptions come from the LLM and OSM-style tags.
//
// Config:
//   AZURE_MAPS_KEY      subscription key from the Azure Maps account
//   AZURE_MAPS_CLIENT_ID + AZURE_MAPS_CLIENT_SECRET   (optional AAD service principal)

const ATLAS = process.env.AZURE_MAPS_ENDPOINT || 'https://atlas.microsoft.com';
const KEY = process.env.AZURE_MAPS_KEY;
const API_VERSION_FUZZY = process.env.AZURE_MAPS_FUZZY_VERSION || '1.0';
const API_VERSION_GEOCODE = process.env.AZURE_MAPS_GEOCODE_VERSION || '2023-06-01';

// Azure Maps does not return place photos; the UI resolves representative images.

export interface AzurePosition { lat: number; lon: number }

export interface AzureFuzzyResult {
  type?: string;
  id?: string;
  score?: number;
  dist?: number;
  position?: AzurePosition;
  poi?: {
    name?: string;
    classifications?: { code?: string; names?: { name?: string }[] }[];
  };
  address?: {
    freeformAddress?: string;
    streetName?: string;
    municipality?: string;
    countrySubdivision?: string;
  };
}

export interface AzureGeocodeResponse {
  features?: {
    geometry?: { coordinates?: [number, number] };
    properties?: { address?: { freeformAddress?: string } };
  }[];
}

export function haversineMiles(aLat: number, aLon: number, bLat: number, bLon: number): number {
  const R = 3958.8;
  const toRad = (v: number) => (v * Math.PI) / 180;
  const dLat = toRad(bLat - aLat);
  const dLon = toRad(bLon - aLon);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(aLat)) * Math.cos(toRad(bLat)) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

export function buildFuzzySearchUrl(params: {
  query: string; lat: number; lon: number; radiusMeters: number; limit?: number;
}): string {
  const url = new URL('/search/fuzzy/json', ATLAS);
  url.searchParams.set('api-version', API_VERSION_FUZZY);
  url.searchParams.set('query', params.query);
  url.searchParams.set('lat', String(params.lat));
  url.searchParams.set('lon', String(params.lon));
  url.searchParams.set('radius', String(Math.round(params.radiusMeters)));
  url.searchParams.set('limit', String(params.limit ?? 12));
  url.searchParams.set('typeahead', 'false');
  return url.toString();
}

export function buildGeocodeUrl(query: string): string {
  const url = new URL('/geocode', ATLAS);
  url.searchParams.set('api-version', API_VERSION_GEOCODE);
  url.searchParams.set('query', query);
  return url.toString();
}

function describeAzureResult(result: AzureFuzzyResult): string {
  const classification = result.poi?.classifications?.[0];
  const label = classification?.names?.[0]?.name || classification?.code;
  if (label) return label.replace(/_/g, ' ');
  return result.address?.streetName ? 'Local place' : 'Local place';
}

export function mapAzureResults(
  results: AzureFuzzyResult[],
  center: AzurePosition,
  maxMiles: number,
  skipSummaries: boolean
): Establishment[] {
  const seen = new Set<string>();
  const mapped: Establishment[] = [];

  for (const result of results) {
    const lat = result.position?.lat;
    const lon = result.position?.lon;
    if (lat == null || lon == null) continue;

    const name = result.poi?.name || result.address?.freeformAddress;
    if (!name) continue;

    const distance = haversineMiles(center.lat, center.lon, lat, lon);
    if (distance > maxMiles) continue;

    const dedupeKey = name.toLowerCase() + '@' + lat.toFixed(4) + ',' + lon.toFixed(4);
    if (seen.has(dedupeKey)) continue;
    seen.add(dedupeKey);

    mapped.push({
      name,
      description: describeAzureResult(result),
      rating: 0,
      address: result.address?.freeformAddress || 'Address not available',
      reviewData: '',
      distance,
      location: { lat, lng: lon } as unknown as Establishment['location'],
      placeId: 'azure:' + (result.id || name),
      photoUrls: [],
      userRatingsTotal: 0,
      isOpenNow: undefined,
      openingHoursText: undefined,
    });
  }

  return mapped.sort((a, b) => a.distance - b.distance);
}

async function azureFetch(url: string, signal?: AbortSignal): Promise<Response> {
  const headers: Record<string, string> = { Accept: 'application/json' };
  if (KEY) headers['subscription-key'] = KEY;
  else if (process.env.AZURE_MAPS_CLIENT_ID && process.env.AZURE_MAPS_CLIENT_SECRET) {
    throw new Error('Azure Maps AAD auth is not implemented yet; set AZURE_MAPS_KEY for now.');
  } else {
    throw new Error('AZURE_MAPS_KEY is not set (MAPS_PROVIDER=azure).');
  }
  return fetch(url, { headers, signal });
}

export async function searchAzurePlaces(
  input: SearchAndSelectBestEstablishmentInput,
  skipSummaries = false
): Promise<Establishment[]> {
  const { placeType, locationQuery, distance } = input;
  const timeout = AbortSignal.timeout(20000);

  let center: AzurePosition;
  const latLng = /^-?\d+(\.\d+)?\s*,\s*-?\d+(\.\d+)?$/.test(locationQuery.trim());
  if (latLng) {
    const [lat, lon] = locationQuery.split(',').map((v) => Number(v.trim()));
    center = { lat, lon };
  } else {
    const geocodeUrl = buildGeocodeUrl(locationQuery);
    const response = await azureFetch(geocodeUrl, timeout);
    if (!response.ok) throw new Error('Azure Maps geocoding failed (' + response.status + ').');
    const body = await response.json() as AzureGeocodeResponse;
    const coordinates = body.features?.[0]?.geometry?.coordinates;
    if (!coordinates) throw new Error('Could not find a location for "' + locationQuery + '".');
    center = { lat: coordinates[1], lon: coordinates[0] };
  }

  const searchUrl = buildFuzzySearchUrl({
    query: placeType,
    lat: center.lat,
    lon: center.lon,
    radiusMeters: distance * 1609.34,
  });
  const response = await azureFetch(searchUrl, timeout);
  if (!response.ok) throw new Error('Azure Maps search failed (' + response.status + ').');
  const body = await response.json() as { results?: AzureFuzzyResult[] };

  const places = mapAzureResults(body.results || [], center, distance, skipSummaries);

  // Azure Maps returns no photos, so resolve representative images for the top
  // results in parallel (cached, best effort). Failures fall back to the branded cover.
  await Promise.all(
    places.slice(0, 8).map(async (place) => {
      const photo = await findPlaceImage(place.name, place.address);
      if (photo) place.photoUrls = [photo];
    })
  );

  // Enrich the first few with a generated description (no reviews exist to summarise).
  if (!skipSummaries) {
    // Lazy import keeps genkit out of the module graph for unit tests and cold starts.
    const { summarizePlaceFlow } = await import('./google');
    for (let index = 0; index < Math.min(3, places.length); index += 1) {
      const summary = await summarizePlaceFlow({
        name: places[index].name,
        reviewData: places[index].description,
      });
      if (summary) places[index].description = summary;
    }
  }

  return places;
}
