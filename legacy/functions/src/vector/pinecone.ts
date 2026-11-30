import { Pinecone } from '@pinecone-database/pinecone';

let pineconeInstance: Pinecone | null = null;

export function getPineconeClient() {
  if (!pineconeInstance) {
    if (!process.env.PINECONE_API_KEY) {
      throw new Error('PINECONE_API_KEY is missing in Cloud Functions environment');
    }
    pineconeInstance = new Pinecone({
      apiKey: process.env.PINECONE_API_KEY,
    });
  }
  return pineconeInstance;
}

export function getPineconeIndex() {
  const client = getPineconeClient();
  const indexName = process.env.PINECONE_POSTS_INDEX || 'spotlight-local-posts';
  return client.Index(indexName);
}
