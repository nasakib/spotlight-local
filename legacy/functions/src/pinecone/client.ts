import { Pinecone, type Index } from '@pinecone-database/pinecone';
import { defineSecret } from 'firebase-functions/params';

/**
 * Secret-managed Pinecone API key. Bind this to the function via
 * `onDocumentCreated({ secrets: [PINECONE_API_KEY], ... }, ...)`.
 */
export const PINECONE_API_KEY = defineSecret('PINECONE_API_KEY');

export interface PostVectorMetadata extends Record<string, string | number> {
  firestoreId: string;
  lat: number;
  lon: number;
  createdAt: number;
}

let cached: Pinecone | null = null;

export function getPostsIndex(): Index<PostVectorMetadata> {
  if (!cached) {
    cached = new Pinecone({ apiKey: PINECONE_API_KEY.value() });
  }
  const indexName = process.env.PINECONE_POSTS_INDEX;
  if (!indexName) throw new Error('PINECONE_POSTS_INDEX env var is required.');
  return cached.index<PostVectorMetadata>(indexName);
}
