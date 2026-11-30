import { Pinecone } from '@pinecone-database/pinecone';
import { getLocalVectorStore } from './local-store';
import type { VectorIndex, VectorNamespace, VectorQuery, VectorRecord } from './types';

export * from './types';
export { getLocalVectorStore, resolveVectorPath } from './local-store';

export type VectorBackend = 'local' | 'pinecone';

/**
 * Which vector backend to use.
 *
 * VECTOR_BACKEND wins when set. Otherwise: if a Pinecone key exists we keep the
 * hosted index (no behaviour change for existing deployments); if not, we fall
 * back to the local store so the app runs with zero infrastructure.
 */
export function resolveVectorBackend(): VectorBackend {
  const explicit = (process.env.VECTOR_BACKEND || '').toLowerCase();
  if (explicit === 'local' || explicit === 'pinecone') return explicit;
  return process.env.PINECONE_API_KEY ? 'pinecone' : 'local';
}

class PineconeNamespaceAdapter implements VectorNamespace {
  // The SDK surface is intentionally compatible; the casts only bridge the
  // SDK's generic metadata type to our plain record type.
  constructor(private readonly ns: ReturnType<ReturnType<Pinecone['Index']>['namespace']>) {}

  async query(options: VectorQuery): Promise<{ matches: { id: string; score: number; metadata?: Record<string, unknown> }[] }> {
    const result = await this.ns.query({
      vector: options.vector,
      topK: options.topK,
      filter: options.filter,
      includeMetadata: options.includeMetadata,
    });
    return {
      matches: (result.matches || []).map((match) => ({
        id: match.id,
        score: match.score ?? 0,
        metadata: match.metadata as Record<string, unknown> | undefined,
      })),
    };
  }

  async upsert(records: VectorRecord[]): Promise<void> {
    await this.ns.upsert(records.map((r) => ({
      id: r.id,
      values: r.values,
      metadata: r.metadata,
    })) as never);
  }

  async deleteOne(id: string): Promise<void> {
    await this.ns.deleteOne({ id });
  }
}

class PineconeIndexAdapter implements VectorIndex {
  constructor(private readonly index: ReturnType<Pinecone['Index']>) {}

  namespace(name: string): VectorNamespace {
    return new PineconeNamespaceAdapter(this.index.namespace(name));
  }
}

let cached: { backend: VectorBackend; index: VectorIndex } | null = null;

export function getVectorIndex(): VectorIndex {
  const backend = resolveVectorBackend();
  if (cached && cached.backend === backend) return cached.index;

  if (backend === 'pinecone') {
    const apiKey = process.env.PINECONE_API_KEY;
    if (!apiKey) throw new Error('VECTOR_BACKEND=pinecone but PINECONE_API_KEY is not set.');
    const client = new Pinecone({ apiKey });
    const indexName = process.env.PINECONE_POSTS_INDEX || 'spotlight-local-posts';
    cached = { backend, index: new PineconeIndexAdapter(client.index(indexName)) };
  } else {
    cached = { backend, index: getLocalVectorStore() };
  }
  return cached.index;
}

export async function getVectorStats() {
  if (resolveVectorBackend() === 'local') {
    const store = getLocalVectorStore();
    await store.ensureLoaded();
    return store.stats();
  }
  return { backend: 'pinecone' as const, namespaces: {}, totalVectors: -1, dimensions: Number(process.env.LOCAL_VECTOR_DIMENSIONS || 768) };
}
