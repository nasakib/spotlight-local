import { describe, it, expect, vi, beforeEach } from 'vitest';

vi.mock('@/services/server/social', () => ({
  followActor: vi.fn(),
  unfollowActor: vi.fn(),
  getFollowers: vi.fn(),
  getFollowing: vi.fn(),
  isFollowing: vi.fn(),
}));

vi.mock('@/features/business/server/db', () => ({
  getBusinessProfileByBusinessId: vi.fn(),
}));

describe('Connections Actions', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('followAction', () => {
    it('follows a user successfully', async () => {
      const { followActor } = await import('@/services/server/social');
      vi.mocked(followActor).mockResolvedValue({ payerType: 'USER', amount: 5 } as never);

      const { followAction } = await import('@/app/pulse/actions/connections');
      const result = await followAction('u1', 'u1', 'USER', 'u2', 'USER');

      expect(result.success).toBe(true);
      expect(followActor).toHaveBeenCalledWith('u1', 'USER', 'u2', 'USER');
    });

    it('allows a business actor owned by the signed-in user to follow', async () => {
      const { followActor } = await import('@/services/server/social');
      const { getBusinessProfileByBusinessId } = await import('@/features/business/server/db');
      vi.mocked(followActor).mockResolvedValue({ payerType: 'USER', amount: 5 } as never);
      vi.mocked(getBusinessProfileByBusinessId).mockResolvedValue({ id: 'b1', ownerId: 'owner-1' } as never);

      const { followAction } = await import('@/app/pulse/actions/connections');
      const result = await followAction('owner-1', 'b1', 'BUSINESS', 'u2', 'USER');

      expect(result.success).toBe(true);
      expect(followActor).toHaveBeenCalledWith('b1', 'BUSINESS', 'u2', 'USER');
    });

    it('returns error on failure', async () => {
      const { followActor } = await import('@/services/server/social');
      vi.mocked(followActor).mockRejectedValue(new Error('Cannot follow yourself'));

      const { followAction } = await import('@/app/pulse/actions/connections');
      const result = await followAction('u1', 'u1', 'USER', 'u1', 'USER');

      expect(result.error).toBe('Cannot follow yourself');
    });
  });

  describe('unfollowAction', () => {
    it('unfollows successfully', async () => {
      const { unfollowActor } = await import('@/services/server/social');
      vi.mocked(unfollowActor).mockResolvedValue(undefined);

      const { unfollowAction } = await import('@/app/pulse/actions/connections');
      const result = await unfollowAction('u1', 'u1', 'USER', 'u2', 'USER');

      expect(result.success).toBe(true);
    });
  });

  describe('getFollowersAction', () => {
    it('returns followers list', async () => {
      const { getFollowers } = await import('@/services/server/social');
      vi.mocked(getFollowers).mockResolvedValue([
        { id: 'u2', type: 'USER' },
        { id: 'u3', type: 'USER' },
      ] as never);

      const { getFollowersAction } = await import('@/app/pulse/actions/connections');
      const result = await getFollowersAction('u1', 'USER');

      expect(result.followers).toHaveLength(2);
    });

    it('returns error on failure', async () => {
      const { getFollowers } = await import('@/services/server/social');
      vi.mocked(getFollowers).mockRejectedValue(new Error('Not found'));

      const { getFollowersAction } = await import('@/app/pulse/actions/connections');
      const result = await getFollowersAction('invalid', 'USER');

      expect(result.error).toBe('Not found');
    });
  });

  describe('getFollowingAction', () => {
    it('returns following list', async () => {
      const { getFollowing } = await import('@/services/server/social');
      vi.mocked(getFollowing).mockResolvedValue([
        { id: 'u5', type: 'USER' },
      ] as never);

      const { getFollowingAction } = await import('@/app/pulse/actions/connections');
      const result = await getFollowingAction('u1', 'USER');

      expect(result.following).toHaveLength(1);
    });
  });

  describe('isFollowingAction', () => {
    it('returns true when following', async () => {
      const { isFollowing } = await import('@/services/server/social');
      vi.mocked(isFollowing).mockResolvedValue(true);

      const { isFollowingAction } = await import('@/app/pulse/actions/connections');
      const result = await isFollowingAction('u1', 'USER', 'u2', 'USER');

      expect(result.isFollowing).toBe(true);
    });

    it('returns false when not following', async () => {
      const { isFollowing } = await import('@/services/server/social');
      vi.mocked(isFollowing).mockResolvedValue(false);

      const { isFollowingAction } = await import('@/app/pulse/actions/connections');
      const result = await isFollowingAction('u1', 'USER', 'u99', 'USER');

      expect(result.isFollowing).toBe(false);
    });

    it('returns error on failure', async () => {
      const { isFollowing } = await import('@/services/server/social');
      vi.mocked(isFollowing).mockRejectedValue(new Error('DB error'));

      const { isFollowingAction } = await import('@/app/pulse/actions/connections');
      const result = await isFollowingAction('u1', 'USER', 'u2', 'USER');

      expect(result.error).toBe('DB error');
    });
  });
});

