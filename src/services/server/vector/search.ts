import { getPineconeIndex } from './pinecone';
import { generateEmbedding } from './embeddings';
import { VectorMetadata } from './index-manager';
import { calculateGeohash, getDistanceInMeters } from '@/services/server/geohash';

export interface SearchFilters {
  city?: string;
  state?: string;
  type?: 'post' | 'plan' | 'business';
  /** If provided with lng, enables geo-bounded search. */
  latitude?: number;
  longitude?: number;
  /** Search radius in miles. Default: 5. */
  radiusMiles?: number;
}

export interface SearchResult {
  firestoreId: string;
  score?: number;
  type?: string;
  preview?: string;
  city?: string;
}

export async function vectorSearch(
  query: string,
  filters?: SearchFilters,
  topK: number = 20
): Promise<SearchResult[]> {
  const queryEmbedding = await generateEmbedding(query);
  const index = getPineconeIndex();

  // Everything lives in one namespace; the type is a metadata filter so a
  // single index serves posts, plans and businesses.
  const namespace = 'default';

  // Build pinecone metadata filter
  const filter: Record<string, unknown> = {};
  if (filters?.city) {
    filter.city = { $eq: filters.city };
  }
  if (filters?.state) {
    filter.state = { $eq: filters.state };
  }
  if (filters?.type) {
    filter.type = { $eq: filters.type };
  }

  // Geo-bounded search: add geohash prefix filter for coarse spatial narrowing
  const hasGeo = filters?.latitude != null && filters?.longitude != null;
  const radiusMiles = filters?.radiusMiles ?? 5;
  const radiusMeters = radiusMiles * 1609.34;

  if (hasGeo) {
    // Precision 4 covers ~39km x 19km — good for a 5-mile radius
    // Precision 5 covers ~5km x 5km — good for tighter searches
    const geoPrecision = radiusMiles <= 2 ? 5 : 4;
    const centerHash = calculateGeohash(filters!.latitude!, filters!.longitude!, geoPrecision);
    filter.geohash_prefix = { $eq: centerHash };
  }

  // Over-fetch to allow post-filtering
  const fetchK = hasGeo ? topK * 3 : topK;

  const results = await index.namespace(namespace).query({
    vector: queryEmbedding,
    topK: fetchK,
    filter: Object.keys(filter).length > 0 ? filter : undefined,
    includeMetadata: true,
  });

  let mapped = results.matches.map(match => {
    const metadata = match.metadata as unknown as VectorMetadata;
    return {
      firestoreId: metadata?.firestoreId || match.id,
      score: match.score,
      type: metadata?.type,
      preview: metadata?.content_preview,
      city: metadata?.city,
      _lat: metadata?.latitude,
      _lng: metadata?.longitude,
    };
  });

  // Post-filter: precise Haversine distance check
  if (hasGeo) {
    mapped = mapped.filter(r => {
      if (r._lat == null || r._lng == null) return true; // no coords → include (text-only)
      const dist = getDistanceInMeters(filters!.latitude!, filters!.longitude!, r._lat, r._lng);
      return dist <= radiusMeters;
    }).slice(0, topK);
  }

  // Strip internal geo fields from output
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  return mapped.map(({ _lat, _lng, ...rest }) => rest);
}

