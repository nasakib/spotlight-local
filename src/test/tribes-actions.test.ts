import { describe, it, expect, vi, beforeEach } from 'vitest';

vi.mock('@/services/server/social', () => ({
  getTribes: vi.fn(),
  createTribe: vi.fn(),
  joinTribe: vi.fn(),
  leaveTribe: vi.fn(),
  isTribeMember: vi.fn(),
}));

vi.mock('@/features/tribes/server/db', () => ({
  getUserTribes: vi.fn(),
  getSponsoredTribes: vi.fn(),
}));

describe('Tribes Actions', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('getTribesAction', () => {
    it('returns tribes list', async () => {
      const { getTribes } = await import('@/services/server/social');
      vi.mocked(getTribes).mockResolvedValue([
        { id: 'c1', name: 'Coffee Lovers', description: 'For coffee enthusiasts', memberCount: 12, createdAt: new Date().toISOString(), creatorId: 'u1' },
      ] as never);

      const { getTribesAction } = await import('@/app/tribes/actions');
      const result = await getTribesAction();

      expect(result.tribes).toHaveLength(1);
      expect(result.tribes![0].name).toBe('Coffee Lovers');
    });

    it('returns error on failure', async () => {
      const { getTribes } = await import('@/services/server/social');
      vi.mocked(getTribes).mockRejectedValue(new Error('DB timeout'));

      const { getTribesAction } = await import('@/app/tribes/actions');
      const result = await getTribesAction();

      expect(result.error).toBe('A network error occurred. Check your connection and try again.');
    });
  });

  describe('createTribeAction', () => {
    it('creates a tribe successfully', async () => {
      const { createTribe } = await import('@/services/server/social');
      vi.mocked(createTribe).mockResolvedValue({
        id: 'c-new', name: 'Art Club', description: 'Local artists', memberCount: 1, createdAt: new Date().toISOString(), creatorId: 'u1',
      } as never);

      const { createTribeAction } = await import('@/app/tribes/actions');
      const result = await createTribeAction('u1', 'Art Club', 'Local artists', 'u1');

      expect(result.tribe).toBeDefined();
      expect(result.tribe!.name).toBe('Art Club');
    });
  });

  describe('joinTribeAction', () => {
    it('joins successfully', async () => {
      const { joinTribe } = await import('@/services/server/social');
      vi.mocked(joinTribe).mockResolvedValue(undefined);

      const { joinTribeAction } = await import('@/app/tribes/actions');
      const result = await joinTribeAction('u1', 'c1', 'u1');

      expect(result.success).toBe(true);
      expect(joinTribe).toHaveBeenCalledWith('c1', 'u1', false, undefined);
    });

    it('returns error on failure', async () => {
      const { joinTribe } = await import('@/services/server/social');
      vi.mocked(joinTribe).mockRejectedValue(new Error('Already a member'));

      const { joinTribeAction } = await import('@/app/tribes/actions');
      const result = await joinTribeAction('u1', 'c1', 'u1');

      expect(result.error).toBe('Already a member');
    });
  });

  describe('leaveTribeAction', () => {
    it('leaves successfully', async () => {
      const { leaveTribe } = await import('@/services/server/social');
      vi.mocked(leaveTribe).mockResolvedValue(undefined);

      const { leaveTribeAction } = await import('@/app/tribes/actions');
      const result = await leaveTribeAction('u1', 'c1', 'u1');

      expect(result.success).toBe(true);
    });
  });

  describe('isTribeMemberAction', () => {
    it('returns membership status', async () => {
      const { isTribeMember } = await import('@/services/server/social');
      vi.mocked(isTribeMember).mockResolvedValue(true);

      const { isTribeMemberAction } = await import('@/app/tribes/actions');
      const result = await isTribeMemberAction('c1', 'u1');

      expect(result.isMember).toBe(true);
    });
  });

  describe('getSponsoredTribesAction', () => {
    it('returns sponsored tribes', async () => {
      const { getSponsoredTribes } = await import('@/features/tribes/server/db');
      vi.mocked(getSponsoredTribes).mockResolvedValue([
        { id: 'cs1', name: 'Sponsored Group', description: 'Featured', memberCount: 50, createdAt: new Date().toISOString(), creatorId: 'u1' },
      ] as never);

      const { getSponsoredTribesAction } = await import('@/app/tribes/actions');
      const result = await getSponsoredTribesAction();

      expect(result.tribes).toHaveLength(1);
    });
  });

  describe('getUserTribesAction', () => {
    it('returns user tribes', async () => {
      const { getUserTribes } = await import('@/features/tribes/server/db');
      vi.mocked(getUserTribes).mockResolvedValue([
        { id: 'uc1', name: 'My Tribe', description: 'Personal', memberCount: 3, createdAt: new Date().toISOString(), creatorId: 'u1' },
      ] as never);

      const { getUserTribesAction } = await import('@/app/tribes/actions');
      const result = await getUserTribesAction('u1');

      expect(result.tribes).toHaveLength(1);
    });
  });
});

