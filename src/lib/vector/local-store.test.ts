import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { LocalVectorStore, matchesFilter } from './local-store';

const DIMS = 8;

function basis(index: number): number[] {
  const v = new Array(DIMS).fill(0);
  v[index] = 1;
  return v;
}

describe('LocalVectorStore', () => {
  let dir: string;
  let file: string;

  beforeEach(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sl-vector-'));
    file = path.join(dir, 'vectors.jsonl');
  });

  afterEach(() => {
    fs.rmSync(dir, { recursive: true, force: true });
  });

  it('returns the nearest vector and respects topK', async () => {
    const store = new LocalVectorStore({ filePath: file, dimensions: DIMS });
    const ns = store.namespace('posts');
    await ns.upsert([
      { id: 'a', values: basis(0), metadata: { city: 'Austin' } },
      { id: 'b', values: basis(1), metadata: { city: 'Dallas' } },
      { id: 'c', values: basis(0), metadata: { city: 'Austin' } },
    ]);

    const result = await ns.query({ vector: basis(0), topK: 2, includeMetadata: true });
    expect(result.matches).toHaveLength(2);
    expect(result.matches[0].score).toBeCloseTo(1, 5);
    expect(['a', 'c']).toContain(result.matches[0].id);
  });

  it('filters by equality and numeric range', async () => {
    const store = new LocalVectorStore({ filePath: file, dimensions: DIMS });
    const ns = store.namespace('posts');
    await ns.upsert([
      { id: 'a', values: basis(0), metadata: { city: 'Austin', lat: 30.2 } },
      { id: 'b', values: basis(0), metadata: { city: 'Dallas', lat: 32.7 } },
      { id: 'c', values: basis(0), metadata: { city: 'Austin', lat: 31.0 } },
    ]);

    const byCity = await ns.query({ vector: basis(0), topK: 10, filter: { city: { $eq: 'Austin' } } });
    expect(byCity.matches.map((m) => m.id).sort()).toEqual(['a', 'c']);

    const byRange = await ns.query({
      vector: basis(0),
      topK: 10,
      filter: { lat: { $gte: 30.5, $lte: 31.5 } },
    });
    expect(byRange.matches.map((m) => m.id)).toEqual(['c']);
  });

  it('persists across instances and supports deletion', async () => {
    const first = new LocalVectorStore({ filePath: file, dimensions: DIMS });
    await first.namespace('posts').upsert([
      { id: 'a', values: basis(2), metadata: { city: 'Austin' } },
    ]);

    const second = new LocalVectorStore({ filePath: file, dimensions: DIMS });
    const found = await second.namespace('posts').query({ vector: basis(2), topK: 1 });
    expect(found.matches[0].id).toBe('a');

    await second.namespace('posts').deleteOne('a');
    const after = await second.namespace('posts').query({ vector: basis(2), topK: 1 });
    expect(after.matches).toHaveLength(0);

    const third = new LocalVectorStore({ filePath: file, dimensions: DIMS });
    const reloaded = await third.namespace('posts').query({ vector: basis(2), topK: 1 });
    expect(reloaded.matches).toHaveLength(0);
  });

  it('rejects vectors with the wrong dimension', async () => {
    const store = new LocalVectorStore({ filePath: file, dimensions: DIMS });
    await expect(
      store.namespace('posts').upsert([{ id: 'x', values: [1, 2, 3], metadata: {} }])
    ).rejects.toThrow(/dimension/);
  });

  it('isolates namespaces', async () => {
    const store = new LocalVectorStore({ filePath: file, dimensions: DIMS });
    await store.namespace('posts').upsert([{ id: 'p', values: basis(0), metadata: {} }]);
    await store.namespace('default').upsert([{ id: 'd', values: basis(0), metadata: {} }]);

    const posts = await store.namespace('posts').query({ vector: basis(0), topK: 10 });
    expect(posts.matches.map((m) => m.id)).toEqual(['p']);
  });

  it('evaluates the filter operators the app uses', () => {
    const meta = { city: 'Austin', lat: 30.2, type: 'post' };
    expect(matchesFilter(meta, { city: 'Austin' })).toBe(true);
    expect(matchesFilter(meta, { city: { $ne: 'Dallas' } })).toBe(true);
    expect(matchesFilter(meta, { type: { $in: ['post', 'plan'] } })).toBe(true);
    expect(matchesFilter(meta, { lat: { $gt: 31 } })).toBe(false);
    expect(matchesFilter(meta, { $and: [{ city: 'Austin' }, { lat: { $lt: 31 } }] })).toBe(true);
    expect(matchesFilter(meta, { $or: [{ city: 'Dallas' }, { type: 'post' }] })).toBe(true);
  });
});
