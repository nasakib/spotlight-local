import { describe, it, expect } from 'vitest';
import { convertDocument, unwrapValue } from './firestore-to-cosmos.mjs';

describe('Firestore -> Cosmos conversion', () => {
  it('unwraps scalar and nested values', () => {
    expect(unwrapValue({ stringValue: 'x' })).toBe('x');
    expect(unwrapValue({ integerValue: '42' })).toBe(42);
    expect(unwrapValue({ doubleValue: 1.5 })).toBe(1.5);
    expect(unwrapValue({ booleanValue: true })).toBe(true);
    expect(unwrapValue({ timestampValue: '2026-01-01T00:00:00Z' })).toBe('2026-01-01T00:00:00Z');
    expect(unwrapValue({ geoPointValue: { latitude: 1, longitude: 2 } })).toEqual({ lat: 1, lon: 2 });
    expect(unwrapValue({ arrayValue: { values: [{ stringValue: 'a' }, { integerValue: '2' }] } })).toEqual(['a', 2]);
    expect(unwrapValue({ mapValue: { fields: { k: { stringValue: 'v' } } } })).toEqual({ k: 'v' });
    expect(unwrapValue({ nullValue: null })).toBeNull();
  });

  it('converts a root document and keeps the id', () => {
    const doc = {
      name: 'projects/p/databases/(default)/documents/social_posts/abc123',
      createTime: '2026-01-01T00:00:00Z',
      updateTime: '2026-01-02T00:00:00Z',
      fields: {
        content: { stringValue: 'hello' },
        latitude: { doubleValue: 34.09 },
        tags: { arrayValue: { values: [{ stringValue: 'coffee' }] } },
      },
    };
    const out = convertDocument(doc);
    expect(out.id).toBe('abc123');
    expect(out._collection).toBe('social_posts');
    expect(out._path).toBe('social_posts/abc123');
    expect(out.content).toBe('hello');
    expect(out.tags).toEqual(['coffee']);
    expect(out._parentPath).toBeUndefined();
  });

  it('records the parent path for subcollections', () => {
    const doc = {
      name: 'projects/p/databases/(default)/documents/social_posts/abc123/comments/c1',
      fields: { text: { stringValue: 'nice' } },
    };
    const out = convertDocument(doc);
    expect(out.id).toBe('c1');
    expect(out._collection).toBe('comments');
    expect(out._parentPath).toBe('social_posts/abc123');
  });
});
