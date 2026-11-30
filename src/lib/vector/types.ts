// Shared vector-store contract.
//
// The application only ever needs three operations (query / upsert / deleteOne)
// plus metadata filtering, so both Pinecone and the local store implement this.
// Keeping the surface small is what makes the backend swappable.

export interface VectorRecord {
  id: string;
  values: number[];
  metadata: Record<string, unknown>;
}

export interface VectorMatch {
  id: string;
  score: number;
  metadata?: Record<string, unknown>;
}

export interface VectorQuery {
  vector: number[];
  topK: number;
  filter?: Record<string, unknown>;
  includeMetadata?: boolean;
}

export interface VectorNamespace {
  query(options: VectorQuery): Promise<{ matches: VectorMatch[] }>;
  upsert(records: VectorRecord[]): Promise<void>;
  deleteOne(id: string): Promise<void>;
}

export interface VectorIndex {
  namespace(name: string): VectorNamespace;
}

export interface VectorStoreStats {
  backend: 'local' | 'pinecone';
  path?: string;
  namespaces: Record<string, number>;
  totalVectors: number;
  dimensions: number;
}
