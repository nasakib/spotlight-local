import { getVectorIndex } from '@/lib/vector';

/**
 * Historical name kept for call-site compatibility.
 *
 * The app now talks to the VectorIndex contract in @/lib/vector, which resolves
 * to Pinecone when PINECONE_API_KEY is present and to the local JSONL store
 * otherwise. VECTOR_BACKEND=local|pinecone forces a choice.
 */
export function getPineconeIndex() {
  return getVectorIndex();
}
