import { describe, it, expect, vi, beforeEach } from 'vitest';

// Mock the server-side events module
vi.mock('@/services/server/social/events', () => ({
  getPublicEvents: vi.fn(),
  getFeaturedEvents: vi.fn(),
  seedMockPublicEvents: vi.fn(),
}));

describe('Events Actions', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('getPublicEventsAction', () => {
    it('returns events array on success', async () => {
      const { getPublicEvents } = await import('@/services/server/social/events');
      vi.mocked(getPublicEvents).mockResolvedValue([
        {
          id: 'ev-1',
          title: 'Jazz Night',
          description: 'Live jazz at the park.',
          category: 'Music',
          date: '2026-05-01',
          venue: 'Central Park',
          location: 'Downtown',
          isFeatured: false,
          createdAt: new Date().toISOString(),
        },
      ]);

      const { getPublicEventsAction } = await import('@/app/events/actions');
      const result = await getPublicEventsAction(40.7, -74.0);

      expect(result.events).toHaveLength(1);
      expect(result.events![0].title).toBe('Jazz Night');
      expect(result.error).toBeUndefined();
    });

    it('returns error on failure', async () => {
      const { getPublicEvents } = await import('@/services/server/social/events');
      vi.mocked(getPublicEvents).mockRejectedValue(new Error('Firestore unavailable'));

      const { getPublicEventsAction } = await import('@/app/events/actions');
      const result = await getPublicEventsAction();

      expect(result.error).toBe('A network error occurred. Check your connection and try again.');
    });

    it('works without location params', async () => {
      const { getPublicEvents } = await import('@/services/server/social/events');
      vi.mocked(getPublicEvents).mockResolvedValue([]);

      const { getPublicEventsAction } = await import('@/app/events/actions');
      const result = await getPublicEventsAction();

      expect(result.events).toEqual([]);
      expect(getPublicEvents).toHaveBeenCalledWith(undefined, undefined);
    });
  });

  describe('getFeaturedEventsAction', () => {
    it('returns featured events', async () => {
      const { getFeaturedEvents } = await import('@/services/server/social/events');
      vi.mocked(getFeaturedEvents).mockResolvedValue([
        {
          id: 'ev-featured',
          title: 'Featured Concert',
          description: 'Headliner show.',
          category: 'Music',
          date: '2026-05-10',
          venue: 'Stadium',
          location: 'Uptown',
          isFeatured: true,
          featuredBy: 'user-1',
          createdAt: new Date().toISOString(),
        },
      ]);

      const { getFeaturedEventsAction } = await import('@/app/events/actions');
      const result = await getFeaturedEventsAction();

      expect(result.events).toHaveLength(1);
      expect(result.events![0].isFeatured).toBe(true);
    });
  });

  describe('seedMockEventsAction', () => {
    it('returns success', async () => {
      const { seedMockPublicEvents } = await import('@/services/server/social/events');
      vi.mocked(seedMockPublicEvents).mockResolvedValue(undefined);

      const { seedMockEventsAction } = await import('@/app/events/actions');
      const result = await seedMockEventsAction();

      expect(result.success).toBe(true);
    });

    it('returns error on failure', async () => {
      const { seedMockPublicEvents } = await import('@/services/server/social/events');
      vi.mocked(seedMockPublicEvents).mockRejectedValue(new Error('Batch write failed'));

      const { seedMockEventsAction } = await import('@/app/events/actions');
      const result = await seedMockEventsAction();

      expect(result.error).toBe('Batch write failed');
    });
  });
});

