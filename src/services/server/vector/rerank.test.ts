import { describe, expect, it } from 'vitest';

import { rerankSearchCandidates } from './rerank';

describe('rerankSearchCandidates', () => {
  it('lets exact keyword matches outrank lexically weak semantic candidates', () => {
    const ranked = rerankSearchCandidates('cheap tacos near downtown', [
      {
        firestoreId: 'semantic-only',
        vectorScore: 0.92,
        content: 'Budget friendly burritos and quesadillas in midtown for late bites.',
        createdAt: '2026-05-01T10:00:00.000Z',
      },
      {
        firestoreId: 'keyword-dominant',
        vectorScore: 0.61,
        content: 'Cheap tacos near downtown with patio seating and fast service.',
        venue: 'Downtown Taco Market',
        createdAt: '2026-05-01T10:00:00.000Z',
      },
    ]);

    expect(ranked[0].firestoreId).toBe('keyword-dominant');
    expect(ranked[0].debug.lexical).toBeGreaterThan(ranked[1].debug.lexical);
  });

  it('falls back to semantic strength when lexical overlap is minimal', () => {
    const ranked = rerankSearchCandidates('cozy study spot tonight', [
      {
        firestoreId: 'semantic-best',
        vectorScore: 0.96,
        content: 'Quiet cafe with couches, wifi, and late hours for studying after work.',
        createdAt: '2026-05-01T10:00:00.000Z',
      },
      {
        firestoreId: 'weak-match',
        vectorScore: 0.32,
        content: 'Cheap tacos and sports on big screens all afternoon.',
        createdAt: '2026-05-01T10:00:00.000Z',
      },
    ]);

    expect(ranked[0].firestoreId).toBe('semantic-best');
    expect(ranked[0].debug.vector).toBeGreaterThan(ranked[1].debug.vector);
  });

  it('applies recency and local boosts when location is available', () => {
    const ranked = rerankSearchCandidates(
      'pizza',
      [
        {
          firestoreId: 'fresh-local',
          vectorScore: 0.68,
          content: 'Pizza pop-up with late slices.',
          createdAt: '2026-05-02T12:00:00.000Z',
          latitude: 40.7128,
          longitude: -74.006,
        },
        {
          firestoreId: 'old-far',
          vectorScore: 0.68,
          content: 'Pizza pop-up with late slices.',
          createdAt: '2026-03-01T12:00:00.000Z',
          latitude: 34.0522,
          longitude: -118.2437,
        },
      ],
      {
        latitude: 40.7128,
        longitude: -74.006,
        radiusMiles: 5,
        now: new Date('2026-05-02T13:00:00.000Z'),
      },
    );

    expect(ranked[0].firestoreId).toBe('fresh-local');
    expect(ranked[0].debug.local).toBeGreaterThan(ranked[1].debug.local);
    expect(ranked[0].debug.recency).toBeGreaterThan(ranked[1].debug.recency);
  });
});
