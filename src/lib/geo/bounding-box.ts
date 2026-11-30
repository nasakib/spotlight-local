/**
 * Spatial helper used by `searchLocalPulse` to translate a (lat, lon, radius)
 * query into a Pinecone metadata filter (lat/lon ranges).
 *
 * Pinecone does not support true geospatial operators, but it supports
 * range filters on numeric metadata fields. A bounding box is a perfect
 * cheap pre-filter; we then optionally re-rank/refine in application code.
 */

const EARTH_RADIUS_KM = 6371;

export interface BoundingBox {
  minLat: number;
  maxLat: number;
  minLon: number;
  maxLon: number;
}

export function boundingBoxFromRadius(
  lat: number,
  lon: number,
  radiusKm: number,
): BoundingBox {
  const latDelta = (radiusKm / EARTH_RADIUS_KM) * (180 / Math.PI);
  const lonDelta =
    (radiusKm / (EARTH_RADIUS_KM * Math.cos((lat * Math.PI) / 180))) *
    (180 / Math.PI);

  return {
    minLat: lat - latDelta,
    maxLat: lat + latDelta,
    minLon: lon - lonDelta,
    maxLon: lon + lonDelta,
  };
}

