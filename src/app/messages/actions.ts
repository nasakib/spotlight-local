'use server';

import { assertActorOwnership } from '@/lib/actor-auth';
import { authedAction } from '@/lib/authed-action';
import { assertActorAccess } from '@/lib/server-auth';
import { friendlyError } from '@/shared/utils/friendly-error';
import {
  getOrCreateDmThread,
  createGroupThread,
  sendMessage,
  getMessages,
  getUserThreads,
  getOrCreateTribeThread,
  getThreadInfo,
} from '@/services/server/social';
import type { ChatThreadData, ChatMessageData } from '@/services/server/social';

async function assertThreadAccess(actorId: string, threadId: string) {
  const threads = await getUserThreads(actorId);
  if (threads.some((thread) => thread.id === threadId)) {
    return;
  }

  const info = await getThreadInfo(threadId);
  if (info?.type === 'TRIBE') {
    return;
  }

  throw new Error('Unauthorized access attempt.');
}

export const getOrCreateDmThreadAction = authedAction(
  async (
    authUserId: string,
    userId1: string,
    userId2: string
  ): Promise<{ thread?: ChatThreadData; error?: string }> => {
    try {
      await assertActorOwnership(authUserId, userId1, 'USER');
      const thread = await getOrCreateDmThread(userId1, userId2);
      return JSON.parse(JSON.stringify({ thread }));
    } catch (e: unknown) {
      return { error: friendlyError(e, 'Failed to start a conversation.') };
    }
  }
);

export const createGroupThreadAction = authedAction(
  async (
    authUserId: string,
    name: string,
    participantIds: string[],
    creatorId: string
  ): Promise<{ thread?: ChatThreadData; error?: string }> => {
    try {
      await assertActorOwnership(authUserId, creatorId, 'USER');
      const thread = await createGroupThread(name, participantIds, creatorId);
      return JSON.parse(JSON.stringify({ thread }));
    } catch (e: unknown) {
      return { error: friendlyError(e, 'Failed to create group chat.') };
    }
  }
);

export const sendMessageAction = authedAction(
  async (
    authUserId: string,
    threadId: string,
    authorId: string,
    authorType: 'USER' | 'BUSINESS',
    authorName: string,
    content: string,
    authorImage?: string,
    mediaUrls?: string[],
    mediaType?: 'image' | 'video' | 'audio',
    replyTo?: { id: string; content: string; author: string }
  ): Promise<{ message?: ChatMessageData; error?: string }> => {
    try {
      await assertActorOwnership(authUserId, authorId, authorType);
      await assertThreadAccess(authorId, threadId);
      const message = await sendMessage(threadId, authorId, authorType, authorName, content, authorImage, mediaUrls, mediaType, replyTo);
      return JSON.parse(JSON.stringify({ message }));
    } catch (e: unknown) {
      return { error: friendlyError(e, 'Your message could not be sent. Please try again.') };
    }
  }
);

export async function getMessagesAction(
  idToken: string,
  threadId: string,
  actorId: string,
  actorType: 'USER' | 'BUSINESS',
  limit: number = 50
): Promise<{ messages?: ChatMessageData[]; error?: string }> {
  try {
    await assertActorAccess(idToken, actorId, actorType);
    await assertThreadAccess(actorId, threadId);
    const messages = await getMessages(threadId, limit);
    return JSON.parse(JSON.stringify({ messages }));
  } catch (e: unknown) {
    return { error: friendlyError(e, 'Failed to load messages.') };
  }
}

async function getUserThreadsAction(
  actorId: string
): Promise<{ threads?: ChatThreadData[]; error?: string }> {
  try {
    const threads = await getUserThreads(actorId);
    return JSON.parse(JSON.stringify({ threads }));
  } catch (e: unknown) {
    return { error: friendlyError(e, 'Failed to load your conversations.') };
  }
}

export async function getThreadsAction(
  idToken: string,
  actorId: string,
  actorType: 'USER' | 'BUSINESS'
): Promise<{ threads?: ChatThreadData[]; error?: string }> {
  try {
    await assertActorAccess(idToken, actorId, actorType);
  } catch (e: unknown) {
    return { error: friendlyError(e, 'Failed to load your conversations.') };
  }
  return getUserThreadsAction(actorId);
}

export async function getTribeThreadAction(
  tribeId: string,
  tribeName: string
): Promise<{ thread?: ChatThreadData; error?: string }> {
  try {
    const thread = await getOrCreateTribeThread(tribeId, tribeName);
    return JSON.parse(JSON.stringify({ thread }));
  } catch (e: unknown) {
    return { error: friendlyError(e, 'Failed to load the tribe chat.') };
  }
}

export const toggleThreadAiAction = authedAction(
  async (
    authUserId: string,
    threadId: string,
    userId: string,
    enabled: boolean
  ): Promise<{ success?: boolean; error?: string }> => {
    try {
      await assertActorOwnership(authUserId, userId);
      await assertThreadAccess(userId, threadId);
      const { toggleThreadAi } = await import('@/services/server/social/messaging');
      await toggleThreadAi(threadId, userId, enabled);
      return { success: true };
    } catch (e: unknown) {
      return { error: friendlyError(e, 'Failed to toggle AI assistant.') };
    }
  }
);

export async function getThreadInfoAction(
  idToken: string,
  threadId: string,
  actorId: string,
  actorType: 'USER' | 'BUSINESS'
): Promise<{ info?: { type: string; isAiEnabled: boolean; tribeId?: string }; error?: string }> {
  try {
    await assertActorAccess(idToken, actorId, actorType);
    await assertThreadAccess(actorId, threadId);
    const info = await getThreadInfo(threadId);
    return { info: info || undefined };
  } catch (e: unknown) {
    return { error: friendlyError(e, 'Failed to get thread information.') };
  }
}
