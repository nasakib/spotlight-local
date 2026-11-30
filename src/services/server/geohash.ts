import geohash from 'ngeohash';

/**
 * Calculates a geohash for a given latitude and longitude.
 * @param lat Latitude
 * @param lng Longitude
 * @param precision Geohash length (e.g., 7 for ~153m x 153m accuracy, 8 for ~38m x 19m)
 * @returns The calculated geohash string
 */
export function calculateGeohash(lat: number, lng: number, precision: number = 7): string {
  return geohash.encode(lat, lng, precision);
}

/**
 * Gets the neighboring geohashes for a given geohash (including the center itself).
 * Useful for querying nearby locations across geohash boundaries.
 * @param hash The center geohash
 * @returns Array of 9 geohashes (center + 8 neighbors)
 */
export function getGeohashNeighbors(hash: string): string[] {
  const neighbors = geohash.neighbors(hash);
  return [hash, ...neighbors];
}

/**
 * Calculates the distance between two coordinate pairs in meters.
 * Uses the Haversine formula.
 */
export function getDistanceInMeters(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371e3; // Earth's radius in meters
  const p1 = lat1 * Math.PI / 180;
  const p2 = lat2 * Math.PI / 180;
  const dp = (lat2 - lat1) * Math.PI / 180;
  const dl = (lon2 - lon1) * Math.PI / 180;

  const a = Math.sin(dp / 2) * Math.sin(dp / 2) +
            Math.cos(p1) * Math.cos(p2) *
            Math.sin(dl / 2) * Math.sin(dl / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));

  return R * c;
}

