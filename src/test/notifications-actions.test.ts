import { describe, it, expect, vi, beforeEach } from 'vitest';

vi.mock('@/services/server/social', () => ({
  getNotifications: vi.fn(),
  markNotificationAsRead: vi.fn(),
  markAllNotificationsAsRead: vi.fn(),
  getUnreadNotificationCount: vi.fn(),
}));

describe('Notifications Actions', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('getNotificationsAction', () => {
    it('returns notifications list', async () => {
      const { getNotifications } = await import('@/services/server/social');
      vi.mocked(getNotifications).mockResolvedValue([
        {
          id: 'n1', recipientId: 'u1', type: 'follow',
          actorId: 'u2', actorName: 'Jane', message: 'Jane followed you.',
          read: false, createdAt: new Date().toISOString(),
        },
        {
          id: 'n2', recipientId: 'u1', type: 'like',
          actorId: 'u3', actorName: 'Bob', message: 'Bob liked your pulse.',
          read: true, createdAt: new Date().toISOString(),
        },
      ] as never);

      const { getNotificationsAction } = await import('@/app/pulse/actions/notifications');
      const result = await getNotificationsAction('u1', 30);

      expect(result.notifications).toHaveLength(2);
      expect(result.notifications![0].type).toBe('follow');
    });

    it('returns error on failure', async () => {
      const { getNotifications } = await import('@/services/server/social');
      vi.mocked(getNotifications).mockRejectedValue(new Error('Permission denied'));

      const { getNotificationsAction } = await import('@/app/pulse/actions/notifications');
      const result = await getNotificationsAction('u1');

      expect(result.error).toBe('Permission denied');
    });
  });

  describe('markNotificationAsReadAction', () => {
    it('marks single notification as read', async () => {
      const { markNotificationAsRead } = await import('@/services/server/social');
      vi.mocked(markNotificationAsRead).mockResolvedValue(undefined);

      const { markNotificationAsReadAction } = await import('@/app/pulse/actions/notifications');
      const result = await markNotificationAsReadAction('mock-token', 'u1', 'n1');

      expect(result.success).toBe(true);
      expect(markNotificationAsRead).toHaveBeenCalledWith('u1', 'n1');
    });
  });

  describe('markAllNotificationsAsReadAction', () => {
    it('marks all notifications as read', async () => {
      const { markAllNotificationsAsRead } = await import('@/services/server/social');
      vi.mocked(markAllNotificationsAsRead).mockResolvedValue(undefined);

      const { markAllNotificationsAsReadAction } = await import('@/app/pulse/actions/notifications');
      const result = await markAllNotificationsAsReadAction('mock-token', 'u1');

      expect(result.success).toBe(true);
      expect(markAllNotificationsAsRead).toHaveBeenCalledWith('u1');
    });
  });

  describe('getUnreadNotificationCountAction', () => {
    it('returns unread count', async () => {
      const { getUnreadNotificationCount } = await import('@/services/server/social');
      vi.mocked(getUnreadNotificationCount).mockResolvedValue(5);

      const { getUnreadNotificationCountAction } = await import('@/app/pulse/actions/notifications');
      const result = await getUnreadNotificationCountAction('u1');

      expect(result.count).toBe(5);
    });

    it('returns zero when no unread', async () => {
      const { getUnreadNotificationCount } = await import('@/services/server/social');
      vi.mocked(getUnreadNotificationCount).mockResolvedValue(0);

      const { getUnreadNotificationCountAction } = await import('@/app/pulse/actions/notifications');
      const result = await getUnreadNotificationCountAction('u1');

      expect(result.count).toBe(0);
    });
  });
});

