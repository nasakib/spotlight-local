import fs from 'node:fs';
import path from 'node:path';
import type {
  VectorIndex,
  VectorMatch,
  VectorNamespace,
  VectorQuery,
  VectorRecord,
  VectorStoreStats,
} from './types';

// A small, dependency-free vector database.
//
// Design goals, in order:
//   1. Zero infrastructure and zero monthly cost (a single JSONL file).
//   2. Exact cosine similarity, so results match a hosted index at demo scale.
//   3. The same query/filter semantics the app already uses with Pinecone.
//
// This is deliberately a brute-force index: at 10k posts x 768 dims a query is
// a few milliseconds. Above ~100k vectors, move the storage layer to SQLite with
// sqlite-vec or pgvector without touching the call sites.

interface Entry {
  values: Float32Array;
  metadata: Record<string, unknown>;
}

interface PersistedRecord {
  ns: string;
  id: string;
  v: number[];
  m: Record<string, unknown>;
}

const DEFAULT_DIMENSIONS = 768;

export function resolveVectorPath(): string {
  return path.resolve(process.env.LOCAL_VECTOR_PATH || path.join(process.cwd(), 'data', 'vector', 'vectors.jsonl'));
}

function normalize(values: number[] | Float32Array): Float32Array {
  const out = new Float32Array(values.length);
  let sum = 0;
  for (let i = 0; i < values.length; i += 1) {
    const v = values[i];
    out[i] = v;
    sum += v * v;
  }
  const norm = Math.sqrt(sum);
  if (norm > 0) {
    for (let i = 0; i < out.length; i += 1) out[i] /= norm;
  }
  return out;
}

function dot(a: Float32Array, b: Float32Array): number {
  let sum = 0;
  const len = Math.min(a.length, b.length);
  for (let i = 0; i < len; i += 1) sum += a[i] * b[i];
  return sum;
}

function compare(value: unknown, condition: unknown): boolean {
  if (condition !== null && typeof condition === 'object' && !Array.isArray(condition)) {
    for (const [op, operand] of Object.entries(condition as Record<string, unknown>)) {
      switch (op) {
        case '$eq':
          if (value !== operand) return false;
          break;
        case '$ne':
          if (value === operand) return false;
          break;
        case '$in':
          if (!Array.isArray(operand) || !operand.includes(value)) return false;
          break;
        case '$nin':
          if (Array.isArray(operand) && operand.includes(value)) return false;
          break;
        case '$gt':
          if (typeof value !== 'number' || value <= (operand as number)) return false;
          break;
        case '$gte':
          if (typeof value !== 'number' || value < (operand as number)) return false;
          break;
        case '$lt':
          if (typeof value !== 'number' || value >= (operand as number)) return false;
          break;
        case '$lte':
          if (typeof value !== 'number' || value > (operand as number)) return false;
          break;
        default:
          return false;
      }
    }
    return true;
  }
  return value === condition;
}

export function matchesFilter(
  metadata: Record<string, unknown>,
  filter?: Record<string, unknown>
): boolean {
  if (!filter) return true;
  for (const [key, condition] of Object.entries(filter)) {
    if (key === '$and') {
      if (!Array.isArray(condition)) return false;
      if (!condition.every((clause) => matchesFilter(metadata, clause as Record<string, unknown>))) return false;
      continue;
    }
    if (key === '$or') {
      if (!Array.isArray(condition)) return false;
      if (!condition.some((clause) => matchesFilter(metadata, clause as Record<string, unknown>))) return false;
      continue;
    }
    if (!compare(metadata[key], condition)) return false;
  }
  return true;
}

class LocalNamespace implements VectorNamespace {
  constructor(private readonly store: LocalVectorStore, private readonly name: string) {}

  async query(options: VectorQuery): Promise<{ matches: VectorMatch[] }> {
    return this.store.query(this.name, options);
  }

  async upsert(records: VectorRecord[]): Promise<void> {
    return this.store.upsert(this.name, records);
  }

  async deleteOne(id: string): Promise<void> {
    return this.store.deleteOne(this.name, id);
  }
}

export class LocalVectorStore implements VectorIndex {
  private readonly namespaces = new Map<string, Map<string, Entry>>();
  private loaded = false;
  private lines = 0;
  private writing: Promise<void> = Promise.resolve();
  private readonly filePath: string;
  private dimensions: number;

  constructor(options: { filePath?: string; dimensions?: number } = {}) {
    this.filePath = options.filePath || resolveVectorPath();
    this.dimensions = options.dimensions || Number(process.env.LOCAL_VECTOR_DIMENSIONS || DEFAULT_DIMENSIONS);
  }

  /** Load the persisted file so stats/queries reflect what is actually stored. */
  async ensureLoaded(): Promise<void> {
    await this.load();
  }

  namespace(name: string): VectorNamespace {
    return new LocalNamespace(this, name || 'default');
  }

  stats(): VectorStoreStats {
    const counts: Record<string, number> = {};
    let total = 0;
    for (const [name, entries] of this.namespaces) {
      counts[name] = entries.size;
      total += entries.size;
    }
    return {
      backend: 'local',
      path: this.filePath,
      namespaces: counts,
      totalVectors: total,
      dimensions: this.dimensions,
    };
  }

  async query(namespace: string, options: VectorQuery): Promise<{ matches: VectorMatch[] }> {
    await this.load();
    const entries = this.namespaces.get(namespace || 'default');
    if (!entries || entries.size === 0) return { matches: [] };

    const queryVector = normalize(options.vector);
    if (queryVector.length !== this.dimensions) {
      throw new Error(
        '[vector] query dimension ' + queryVector.length + ' does not match index dimension ' + this.dimensions
        + '. Re-embed the corpus or change LOCAL_VECTOR_DIMENSIONS.'
      );
    }

    const scored: VectorMatch[] = [];
    for (const [id, entry] of entries) {
      if (!matchesFilter(entry.metadata, options.filter)) continue;
      scored.push({
        id,
        score: dot(queryVector, entry.values),
        metadata: options.includeMetadata === false ? undefined : entry.metadata,
      });
    }

    scored.sort((a, b) => b.score - a.score);
    return { matches: scored.slice(0, Math.max(1, options.topK)) };
  }

  async upsert(namespace: string, records: VectorRecord[]): Promise<void> {
    await this.load();
    const ns = namespace || 'default';
    if (!this.namespaces.has(ns)) this.namespaces.set(ns, new Map());
    const entries = this.namespaces.get(ns)!;

    const payload: string[] = [];
    for (const record of records) {
      if (record.values.length !== this.dimensions) {
        throw new Error(
          '[vector] record ' + record.id + ' has dimension ' + record.values.length + ', expected ' + this.dimensions + '.'
        );
      }
      const values = normalize(record.values);
      entries.set(record.id, { values, metadata: record.metadata || {} });
      payload.push(JSON.stringify({ ns, id: record.id, v: Array.from(values), m: record.metadata || {} }));
    }

    await this.append(payload);
    if (this.lines > entries.size * 4 + 1000) await this.compact();
  }

  async deleteOne(namespace: string, id: string): Promise<void> {
    await this.load();
    const entries = this.namespaces.get(namespace || 'default');
    if (!entries || !entries.delete(id)) return;
    await this.compact();
  }

  private async append(lines: string[]): Promise<void> {
    if (lines.length === 0) return;
    this.writing = this.writing.then(async () => {
      await fs.promises.mkdir(path.dirname(this.filePath), { recursive: true });
      await fs.promises.appendFile(this.filePath, lines.join('\n') + '\n', 'utf8');
      this.lines += lines.length;
    });
    await this.writing;
  }

  private async compact(): Promise<void> {
    const rows: string[] = [];
    for (const [ns, entries] of this.namespaces) {
      for (const [id, entry] of entries) {
        rows.push(JSON.stringify({ ns, id, v: Array.from(entry.values), m: entry.metadata }));
      }
    }
    this.writing = this.writing.then(async () => {
      await fs.promises.mkdir(path.dirname(this.filePath), { recursive: true });
      const tmp = this.filePath + '.tmp';
      await fs.promises.writeFile(tmp, rows.length ? rows.join('\n') + '\n' : '', 'utf8');
      await fs.promises.rename(tmp, this.filePath);
      this.lines = rows.length;
    });
    await this.writing;
  }

  private async load(): Promise<void> {
    if (this.loaded) return;
    this.loaded = true;
    let raw = '';
    try {
      raw = await fs.promises.readFile(this.filePath, 'utf8');
    } catch {
      return; // no file yet - empty index
    }
    for (const line of raw.split('\n')) {
      if (!line.trim()) continue;
      try {
        const record = JSON.parse(line) as PersistedRecord;
        if (!record.ns || !record.id || !Array.isArray(record.v)) continue;
        if (record.v.length !== this.dimensions) this.dimensions = record.v.length;
        if (!this.namespaces.has(record.ns)) this.namespaces.set(record.ns, new Map());
        this.namespaces.get(record.ns)!.set(record.id, {
          values: normalize(record.v),
          metadata: record.m || {},
        });
        this.lines += 1;
      } catch {
        // Ignore a torn final line after a crash; the next compaction rewrites it.
      }
    }
  }
}

// Reuse one instance across Next.js hot reloads so we do not reload the file
// on every request (and so concurrent appends share a single queue).
const globalForVector = globalThis as unknown as { __localVectorStore?: LocalVectorStore };

export function getLocalVectorStore(): LocalVectorStore {
  if (!globalForVector.__localVectorStore) {
    globalForVector.__localVectorStore = new LocalVectorStore();
  }
  return globalForVector.__localVectorStore;
}
