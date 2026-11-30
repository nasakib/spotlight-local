import type { Establishment, SearchAndSelectBestEstablishmentInput } from '@/lib/types';

// Free, key-less place search built on OpenStreetMap.
//
// Coverage and ratings are weaker than Google Places (OSM has no review text and
// no star ratings), but it costs nothing and needs no billing account. It is the
// default when GOOGLE_MAPS_API_KEY is absent, which makes the demo runnable
// without a Google Cloud project.
//
// Endpoints are public and rate-limited; set NOMINATIM_URL / OVERPASS_URL to a
// self-hosted instance for anything beyond a demo.

const NOMINATIM_URL = process.env.NOMINATIM_URL || 'https://nominatim.openstreetmap.org';
const OVERPASS_URL = process.env.OVERPASS_URL || 'https://overpass-api.de/api/interpreter';
const USER_AGENT = process.env.OSM_USER_AGENT || 'spotlight-local-demo/1.0 (local demo)';

const PLACEHOLDER_PHOTO = 'https://placehold.co/600x400.png';

interface OverpassElement {
  type: 'node' | 'way' | 'relation';
  id: number;
  lat?: number;
  lon?: number;
  center?: { lat: number; lon: number };
  tags?: Record<string, string>;
}

interface OverpassResponse {
  elements: OverpassElement[];
}

function haversineMiles(aLat: number, aLon: number, bLat: number, bLon: number): number {
  const R = 3958.8;
  const toRad = (v: number) => (v * Math.PI) / 180;
  const dLat = toRad(bLat - aLat);
  const dLon = toRad(bLon - aLon);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(aLat)) * Math.cos(toRad(bLat)) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

/**
 * Map a free-text place type ("coffee", "restaurant OR cafe", "museum") to
 * Overpass tag filters. Unknown terms fall back to a Nominatim name search.
 */
export function tagsForPlaceType(placeType: string): string[] {
  const terms = placeType
    .toLowerCase()
    .split(/\bor\b|,|\//)
    .map((t) => t.trim())
    .filter(Boolean);

  const filters = new Set<string>();
  for (const term of terms) {
    if (/(coffee|cafe|espresso)/.test(term)) {
      filters.add('["amenity"="cafe"]');
      filters.add('["shop"="coffee"]');
    } else if (/(restaurant|dining|food|eat)/.test(term)) {
      filters.add('["amenity"="restaurant"]');
    } else if (/(bar|pub|drinks|cocktail)/.test(term)) {
      filters.add('["amenity"="bar"]');
      filters.add('["amenity"="pub"]');
    } else if (/museum/.test(term)) {
      filters.add('["tourism"="museum"]');
    } else if (/(park|garden|trail)/.test(term)) {
      filters.add('["leisure"="park"]');
      filters.add('["leisure"="garden"]');
    } else if (/(gym|fitness|workout)/.test(term)) {
      filters.add('["leisure"="fitness_centre"]');
    } else if (/(grocery|supermarket|market)/.test(term)) {
      filters.add('["shop"="supermarket"]');
      filters.add('["shop"="convenience"]');
    } else if (/(bakery|pastry|bread)/.test(term)) {
      filters.add('["shop"="bakery"]');
    } else if (/(book)/.test(term)) {
      filters.add('["shop"="books"]');
    } else if (/(hotel|stay|lodging)/.test(term)) {
      filters.add('["tourism"="hotel"]');
    } else if (/(entertainment|cinema|theater|theatre|music|venue)/.test(term)) {
      filters.add('["amenity"="cinema"]');
      filters.add('["amenity"="theatre"]');
      filters.add('["amenity"="music_venue"]');
    }
  }
  return Array.from(filters);
}

async function geocode(query: string): Promise<{ latitude: number; longitude: number }> {
  const url = new URL('/search', NOMINATIM_URL);
  url.searchParams.set('q', query);
  url.searchParams.set('format', 'jsonv2');
  url.searchParams.set('limit', '1');

  const response = await fetch(url, {
    headers: { 'User-Agent': USER_AGENT, Accept: 'application/json' },
    signal: AbortSignal.timeout(15000),
  });
  if (!response.ok) throw new Error('Nominatim geocoding failed (' + response.status + ').');
  const results = await response.json() as { lat: string; lon: string }[];
  if (!results.length) throw new Error('Could not find a location for "' + query + '".');
  return { latitude: Number(results[0].lat), longitude: Number(results[0].lon) };
}

function addressFromTags(tags: Record<string, string>): string {
  if (tags['addr:full']) return tags['addr:full'];
  const parts = [
    [tags['addr:housenumber'], tags['addr:street']].filter(Boolean).join(' '),
    tags['addr:city'] || tags['addr:town'] || tags['addr:village'],
    tags['addr:state'],
    tags['addr:postcode'],
  ].filter(Boolean);
  return parts.length ? parts.join(', ') : 'Address not available';
}

function describeTags(tags: Record<string, string>): string {
  const bits = [
    tags.cuisine ? tags.cuisine.replace(/_/g, ' ') + ' cuisine' : '',
    tags.amenity ? tags.amenity.replace(/_/g, ' ') : '',
    tags.shop ? tags.shop.replace(/_/g, ' ') : '',
    tags.tourism || '',
  ].filter(Boolean);
  return bits.length ? bits.join(' - ') : 'Local place';
}

export async function searchOsmPlaces(
  input: SearchAndSelectBestEstablishmentInput,
  skipSummaries = false
): Promise<Establishment[]> {
  const { placeType, locationQuery, distance } = input;

  const location = /^-?\d+(\.\d+)?\s*,\s*-?\d+(\.\d+)?$/.test(locationQuery.trim())
    ? (() => {
        const [lat, lon] = locationQuery.split(',').map((v) => Number(v.trim()));
        return { latitude: lat, longitude: lon };
      })()
    : await geocode(locationQuery);

  const radiusMeters = Math.round(distance * 1609.34);
  const filters = tagsForPlaceType(placeType);

  let elements: OverpassElement[] = [];
  if (filters.length > 0) {
    const around = '(around:' + radiusMeters + ',' + location.latitude + ',' + location.longitude + ')';
    const clauses = filters.map((filter) => 'nwr' + around + filter + ';').join('\n  ');
    const query = '[out:json][timeout:25];\n(\n  ' + clauses + '\n);\nout center 30;';

    const response = await fetch(OVERPASS_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
        'User-Agent': USER_AGENT,
      },
      body: 'data=' + encodeURIComponent(query),
      signal: AbortSignal.timeout(30000),
    });
    if (!response.ok) throw new Error('Overpass search failed (' + response.status + ').');
    const body = await response.json() as OverpassResponse;
    elements = body.elements || [];
  }

  // Fallback: treat the place type as a name query near the location.
  if (elements.length === 0) {
    const url = new URL('/search', NOMINATIM_URL);
    url.searchParams.set('q', placeType);
    url.searchParams.set('format', 'jsonv2');
    url.searchParams.set('limit', '10');
    url.searchParams.set('viewbox', [
      location.longitude - 0.1,
      location.latitude + 0.1,
      location.longitude + 0.1,
      location.latitude - 0.1,
    ].join(','));
    url.searchParams.set('bounded', '1');
    const response = await fetch(url, {
      headers: { 'User-Agent': USER_AGENT, Accept: 'application/json' },
      signal: AbortSignal.timeout(15000),
    });
    if (response.ok) {
      const results = await response.json() as {
        osm_type?: string; osm_id?: number; lat: string; lon: string; display_name?: string; name?: string;
      }[];
      elements = results.map((r) => ({
        type: (r.osm_type as OverpassElement['type']) || 'node',
        id: r.osm_id || 0,
        lat: Number(r.lat),
        lon: Number(r.lon),
        tags: { name: r.name || r.display_name || placeType },
      }));
    }
  }

  const seen = new Set<string>();
  const places = elements
    .map((element) => {
      const lat = element.lat ?? element.center?.lat;
      const lon = element.lon ?? element.center?.lon;
      const tags = element.tags || {};
      if (lat == null || lon == null) return null;
      const name = tags.name || tags['name:en'];
      if (!name) return null;
      const key = name.toLowerCase() + '@' + lat.toFixed(4) + ',' + lon.toFixed(4);
      if (seen.has(key)) return null;
      seen.add(key);
      return { element, tags, lat, lon, name };
    })
    .filter((p): p is NonNullable<typeof p> => p !== null)
    .map((p) => ({
      ...p,
      distance: haversineMiles(location.latitude, location.longitude, p.lat, p.lon),
    }))
    .filter((p) => p.distance <= distance)
    .sort((a, b) => a.distance - b.distance)
    .slice(0, 12);

  const establishments: Establishment[] = [];
  for (let index = 0; index < places.length; index += 1) {
    const place = places[index];
    const tags = place.tags;
    let summary = describeTags(tags);
    if (!skipSummaries && index < 3) {
      // Lazy import: keeps genkit/AI out of the module graph for unit tests and cold starts.
      const { summarizePlaceFlow } = await import('./google');
      summary = await summarizePlaceFlow({ name: place.name, reviewData: describeTags(tags) });
    }

    establishments.push({
      name: place.name,
      description: summary || describeTags(tags),
      rating: 0,
      address: addressFromTags(tags),
      reviewData: '',
      distance: place.distance,
      // The schema types location as {latitude,longitude} but the UI and the
      // Google provider both use the Places {lat,lng} shape at runtime.
      location: { lat: place.lat, lng: place.lon } as unknown as Establishment['location'],
      placeId: 'osm:' + place.element.type + '/' + place.element.id,
      photoUrls: [PLACEHOLDER_PHOTO],
      userRatingsTotal: 0,
      isOpenNow: undefined,
      openingHoursText: tags.opening_hours,
    });
  }

  return establishments;
}
