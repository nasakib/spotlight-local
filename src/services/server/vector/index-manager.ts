import { getPineconeIndex } from './pinecone';
import { RecordMetadata } from '@pinecone-database/pinecone';
import { calculateGeohash } from '@/services/server/geohash';

export interface VectorMetadata {
  type: 'post' | 'plan' | 'business';
  authorId?: string;
  authorName?: string;
  content_preview?: string;
  city?: string;
  state?: string;
  latitude?: number;
  longitude?: number;
  createdAt?: string;
  firestoreId: string;
  /** Coarse geohash prefix (precision 4) for spatial filtering in vector search. */
  geohash_prefix?: string;
}

export interface UpsertParams {
  id: string;
  values: number[];
  metadata: VectorMetadata;
}

export async function upsertVector(params: UpsertParams) {
  const index = getPineconeIndex();
  
  // Auto-compute geohash_prefix for spatial filtering
  const metadata = { ...params.metadata };
  if (metadata.latitude != null && metadata.longitude != null && !metadata.geohash_prefix) {
    metadata.geohash_prefix = calculateGeohash(metadata.latitude, metadata.longitude, 4);
  }

  const namespace = metadata.type === 'post' ? 'posts' : 'default';

  await index.namespace(namespace).upsert([{
    id: params.id,
    values: params.values,
    metadata: metadata as unknown as Record<string, unknown>
  }]);
}

export async function deleteVector(id: string, type: 'post' | 'plan' | 'business' = 'post') {
  const index = getPineconeIndex();
  const namespace = type === 'post' ? 'posts' : 'default';
  
  // Pinecone SDK type signature bypass
  await index.namespace(namespace).deleteOne(id);
}

