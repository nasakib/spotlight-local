import { describe, it, expect, vi, beforeEach } from 'vitest';

vi.mock('@/services/server/social', () => ({
  getOrCreateDmThread: vi.fn(),
  createGroupThread: vi.fn(),
  sendMessage: vi.fn(),
  getMessages: vi.fn(),
  getUserThreads: vi.fn(),
  getOrCreateTribeThread: vi.fn(),
  getThreadInfo: vi.fn(),
}));

vi.mock('@/features/business/server/db', () => ({
  getBusinessProfileByBusinessId: vi.fn(),
}));

describe('Messaging Actions', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('getOrCreateDmThreadAction', () => {
    it('creates or returns existing DM thread', async () => {
      const { getOrCreateDmThread } = await import('@/services/server/social');
      vi.mocked(getOrCreateDmThread).mockResolvedValue({
        id: 'dm-1', type: 'dm', participantIds: ['u1', 'u2'], createdAt: new Date().toISOString(),
      } as never);

      const { getOrCreateDmThreadAction } = await import('@/app/messages/actions');
      const result = await getOrCreateDmThreadAction('u1', 'u1', 'u2');

      expect(result.thread).toBeDefined();
      expect(result.thread!.id).toBe('dm-1');
      expect(getOrCreateDmThread).toHaveBeenCalledWith('u1', 'u2');
    });

    it('returns error on failure', async () => {
      const { getOrCreateDmThread } = await import('@/services/server/social');
      vi.mocked(getOrCreateDmThread).mockRejectedValue(new Error('User not found'));

      const { getOrCreateDmThreadAction } = await import('@/app/messages/actions');
      const result = await getOrCreateDmThreadAction('u1', 'u1', 'invalid');

      expect(result.error).toBe('The item you’re looking for could not be found. It may have been deleted.');
    });
  });

  describe('createGroupThreadAction', () => {
    it('creates a group thread', async () => {
      const { createGroupThread } = await import('@/services/server/social');
      vi.mocked(createGroupThread).mockResolvedValue({
        id: 'group-1', type: 'group', name: 'Friends Chat', participantIds: ['u1', 'u2', 'u3'], createdAt: new Date().toISOString(),
      } as never);

      const { createGroupThreadAction } = await import('@/app/messages/actions');
      const result = await createGroupThreadAction('u1', 'Friends Chat', ['u1', 'u2', 'u3'], 'u1');

      expect(result.thread!.name).toBe('Friends Chat');
    });
  });

  describe('sendMessageAction', () => {
    it('sends a message successfully', async () => {
      const { getUserThreads, sendMessage } = await import('@/services/server/social');
      vi.mocked(getUserThreads).mockResolvedValue([
        { id: 'dm-1', type: 'DM', participantIds: ['u1', 'u2'], createdAt: new Date().toISOString() },
      ] as never);
      vi.mocked(sendMessage).mockResolvedValue({
        id: 'msg-1', threadId: 'dm-1', authorId: 'u1', content: 'Hello!', createdAt: new Date().toISOString(),
      } as never);

      const { sendMessageAction } = await import('@/app/messages/actions');
      const result = await sendMessageAction('u1', 'dm-1', 'u1', 'USER', 'Test User', 'Hello!');

      expect(result.message).toBeDefined();
      expect(result.message!.content).toBe('Hello!');
    });

    it('allows a business actor owned by the signed-in user to send a message', async () => {
      const { getBusinessProfileByBusinessId } = await import('@/features/business/server/db');
      const { getThreadInfo, getUserThreads, sendMessage } = await import('@/services/server/social');
      vi.mocked(getBusinessProfileByBusinessId).mockResolvedValue({ id: 'b1', ownerId: 'owner-1' } as never);
      vi.mocked(getUserThreads).mockResolvedValue([
        { id: 'dm-1', type: 'DM', participantIds: ['b1', 'u2'], createdAt: new Date().toISOString() },
      ] as never);
      vi.mocked(getThreadInfo).mockResolvedValue({ type: 'DM', isAiEnabled: false } as never);
      vi.mocked(sendMessage).mockResolvedValue({
        id: 'msg-2', threadId: 'dm-1', authorId: 'b1', authorType: 'BUSINESS', content: 'Hello from business!', createdAt: new Date().toISOString(),
      } as never);

      const { sendMessageAction } = await import('@/app/messages/actions');
      const result = await sendMessageAction('owner-1', 'dm-1', 'b1', 'BUSINESS', 'Business Name', 'Hello from business!');

      expect(result.message).toBeDefined();
      expect(sendMessage).toHaveBeenCalledWith(
        'dm-1',
        'b1',
        'BUSINESS',
        'Business Name',
        'Hello from business!',
        undefined,
        undefined,
        undefined,
        undefined
      );
    });

    it('returns error on failure', async () => {
      const { getUserThreads, sendMessage } = await import('@/services/server/social');
      vi.mocked(getUserThreads).mockResolvedValue([
        { id: 'invalid', type: 'DM', participantIds: ['u1', 'u2'], createdAt: new Date().toISOString() },
      ] as never);
      vi.mocked(sendMessage).mockRejectedValue(new Error('Thread not found'));

      const { sendMessageAction } = await import('@/app/messages/actions');
      const result = await sendMessageAction('u1', 'invalid', 'u1', 'USER', 'User', 'Hi');

      expect(result.error).toBe('The item you’re looking for could not be found. It may have been deleted.');
    });
  });

  describe('getMessagesAction', () => {
    it('returns messages for a thread', async () => {
      const { getMessages, getUserThreads } = await import('@/services/server/social');
      vi.mocked(getUserThreads).mockResolvedValue([
        { id: 'dm-1', type: 'DM', participantIds: ['u1', 'u2'], createdAt: new Date().toISOString() },
      ] as never);
      vi.mocked(getMessages).mockResolvedValue([
        { id: 'msg-1', threadId: 'dm-1', authorId: 'u1', content: 'Hi', createdAt: new Date().toISOString() },
        { id: 'msg-2', threadId: 'dm-1', authorId: 'u2', content: 'Hello', createdAt: new Date().toISOString() },
      ] as never);

      const { getMessagesAction } = await import('@/app/messages/actions');
      const result = await getMessagesAction('u1', 'dm-1', 'u1', 'USER', 50);

      expect(result.messages).toHaveLength(2);
    });
  });

  describe('getThreadsAction', () => {
    it('returns user threads', async () => {
      const { getUserThreads } = await import('@/services/server/social');
      vi.mocked(getUserThreads).mockResolvedValue([
        { id: 'dm-1', type: 'dm', participantIds: ['u1', 'u2'], createdAt: new Date().toISOString() },
      ] as never);

      const { getThreadsAction } = await import('@/app/messages/actions');
      const result = await getThreadsAction('u1', 'u1', 'USER');

      expect(result.threads).toHaveLength(1);
    });
  });

  describe('getTribeThreadAction', () => {
    it('returns tribe thread', async () => {
      const { getOrCreateTribeThread } = await import('@/services/server/social');
      vi.mocked(getOrCreateTribeThread).mockResolvedValue({
        id: 'ct-1', type: 'tribe', name: 'Coffee Lovers Chat', participantIds: [], createdAt: new Date().toISOString(),
      } as never);

      const { getTribeThreadAction } = await import('@/app/messages/actions');
      const result = await getTribeThreadAction('c1', 'Coffee Lovers');

      expect(result.thread!.id).toBe('ct-1');
    });
  });
});

