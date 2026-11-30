'use server';

import { getAdminFirestore } from '@/lib/firebase-server';
import { sanitizeForFirestore } from '@/shared/utils/firestore';
import { COLLECTIONS, SUBCOLLECTIONS } from '@/lib/collections';
import { serializeTimestamp } from '@/services/server/db-helpers';
import { FieldValue } from 'firebase-admin/firestore';
import { batchGetUsers } from './users';
import { decryptMessageContent, encryptMessageContent } from '@/shared/utils/message-crypto';
import {
  ASSISTANT_BUSY_REPLY,
  ASSISTANT_FAILURE_REPLY,
  ASSISTANT_PENDING_LABEL,
  containsAiSummonToken,
  MESSAGE_ASSISTANT_HISTORY_LIMIT,
} from '@/features/messaging/utils/assistant-guardrails';

// =================================================================
// TYPES
// =================================================================

export interface ChatThreadData {
  id: string;
  type: 'DM' | 'GROUP' | 'TRIBE';
  name?: string;
  participantIds: string[];
  tribeId?: string;
  lastMessage?: string;
  lastMessageAt?: string;
  createdAt?: string;
  typing?: Record<string, number>;
  aiEnabled?: boolean;
}

export interface ChatMessageData {
  id: string;
  threadId: string;
  authorId: string;
  authorType: 'USER' | 'BUSINESS';
  authorName: string;
  authorImage?: string;
  content: string;
  mediaUrls?: string[];
  mediaType?: 'image' | 'video' | 'audio';
  replyToId?: string;
  replyToContent?: string;
  replyToAuthor?: string;
  aiState?: 'pending' | 'complete' | 'failed';
  promptedByMessageId?: string;
  createdAt: string;
}

const AI_ASSISTANT_ID = 'ai_concierge';
const AI_ASSISTANT_NAME = 'Spotlight AI';
const AI_ASSISTANT_IMAGE = 'https://api.dicebear.com/7.x/bottts/svg?seed=spotlight';

// =================================================================
// DM THREADS
// =================================================================

/**
 * Creates or retrieves a DM thread between two users.
 */
export async function getOrCreateDmThread(
  userId1: string,
  userId2: string
): Promise<ChatThreadData> {
  const db = await getAdminFirestore();

  // Canonical ID so the same two users always get the same thread
  const sortedIds = [userId1, userId2].sort();
  const threadId = `dm_${sortedIds[0]}_${sortedIds[1]}`;

  const threadRef = db.collection(COLLECTIONS.CHAT_THREADS).doc(threadId);
  const threadSnap = await threadRef.get();

  if (threadSnap.exists) {
    const data = threadSnap.data()!;
    return {
      id: threadSnap.id,
      type: data.type,
      name: data.name,
      participantIds: data.participantIds || [],
      lastMessage: data.lastMessage,
      lastMessageAt: serializeTimestamp(data.lastMessageAt) || undefined,
      createdAt: serializeTimestamp(data.createdAt) || undefined,
    };
  }

  const threadData = {
    type: 'DM' as const,
    participantIds: sortedIds,
    createdAt: FieldValue.serverTimestamp(),
  };

  await threadRef.set(threadData);

  return {
    id: threadId,
    type: 'DM',
    participantIds: sortedIds,
    createdAt: new Date().toISOString(),
  };
}

// =================================================================
// GROUP THREADS
// =================================================================

/**
 * Creates a group chat thread.
 */
export async function createGroupThread(
  name: string,
  participantIds: string[],
  creatorId: string
): Promise<ChatThreadData> {
  const db = await getAdminFirestore();

  if (!name?.trim()) throw new Error('Group name is required.');
  if (participantIds.length < 2) throw new Error('A group chat needs at least 2 participants.');

  // Ensure creator is in participants
  const allParticipants = Array.from(new Set([creatorId, ...participantIds]));

  const threadData = sanitizeForFirestore({
    type: 'GROUP' as const,
    name: name.trim(),
    participantIds: allParticipants,
    creatorId,
    isAiEnabled: true,
    createdAt: FieldValue.serverTimestamp(),
    lastMessageAt: FieldValue.serverTimestamp(),
  });

  const docRef = await db.collection(COLLECTIONS.CHAT_THREADS).add(threadData);

  return {
    id: docRef.id,
    type: 'GROUP',
    name: name.trim(),
    participantIds: allParticipants,
    createdAt: new Date().toISOString(),
    lastMessageAt: new Date().toISOString(),
  };
}

// =================================================================
// TRIBE THREADS
// =================================================================

/**
 * Gets a tribe chat thread (creates if not exists).
 */
export async function getOrCreateTribeThread(
  tribeId: string,
  tribeName: string
): Promise<ChatThreadData> {
  const db = await getAdminFirestore();
  const threadId = `tribe_${tribeId}`;
  const threadRef = db.collection(COLLECTIONS.CHAT_THREADS).doc(threadId);
  const threadSnap = await threadRef.get();

  if (threadSnap.exists) {
    const data = threadSnap.data()!;
    return {
      id: threadSnap.id,
      type: 'TRIBE',
      name: data.name,
      participantIds: data.participantIds || [],
      tribeId,
      lastMessage: data.lastMessage,
      lastMessageAt: serializeTimestamp(data.lastMessageAt) || undefined,
      createdAt: serializeTimestamp(data.createdAt) || undefined,
    };
  }

  await threadRef.set({
    type: 'TRIBE',
    name: `${tribeName} Chat`,
    tribeId,
    participantIds: [],
    createdAt: FieldValue.serverTimestamp(),
    lastMessageAt: FieldValue.serverTimestamp(),
  });

  return {
    id: threadId,
    type: 'TRIBE',
    name: `${tribeName} Chat`,
    tribeId,
    participantIds: [],
    createdAt: new Date().toISOString(),
    lastMessageAt: new Date().toISOString(),
  };
}

// =================================================================
// MESSAGES
// =================================================================

/**
 * Send a message in a chat thread.
 */
export async function sendMessage(
  threadId: string,
  authorId: string,
  authorType: 'USER' | 'BUSINESS',
  authorName: string,
  content: string,
  authorImage?: string,
  mediaUrls?: string[],
  mediaType?: 'image' | 'video' | 'audio',
  replyTo?: { id: string; content: string; author: string }
): Promise<ChatMessageData> {
  const db = await getAdminFirestore();
  if (!threadId || (!content?.trim() && (!mediaUrls || mediaUrls.length === 0))) {
    throw new Error('Thread ID and content or media are required.');
  }

  const normalizedContent = content.trim();
  const encryptedContent = normalizedContent
    ? await encryptMessageContent(normalizedContent)
    : '';
  const encryptedReplyToContent = replyTo?.content
    ? await encryptMessageContent(replyTo.content)
    : null;

  let finalAuthorId = authorId;
  let finalAuthorName = authorName;
  let finalAuthorImage = authorImage || null;

  // Check for anonymity if it's a tribe thread
  const threadDoc = await db.collection(COLLECTIONS.CHAT_THREADS).doc(threadId).get();
  const threadData = threadDoc.exists ? threadDoc.data() : undefined;
  if (threadData) {
    if (threadData.type === 'TRIBE' && threadData.tribeId) {
      const memberDoc = await db.collection(COLLECTIONS.TRIBES).doc(threadData.tribeId)
        .collection(SUBCOLLECTIONS.MEMBERS).doc(authorId).get();
      if (memberDoc.exists && memberDoc.data()?.isAnonymous) {
        const { createHash } = await import('crypto');
        const hash = createHash('sha256').update(`${authorId}-${threadData.tribeId}`).digest('hex');
        finalAuthorId = `anon_${hash}`;
        finalAuthorName = `Anonymous ${hash.substring(0, 4)}`;
        finalAuthorImage = `https://api.dicebear.com/7.x/identicon/svg?seed=${hash}`;
      }
    }
  }

  const messageData = sanitizeForFirestore({
    threadId,
    authorId: finalAuthorId,
    authorType,
    authorName: finalAuthorName,
    authorImage: finalAuthorImage,
    content: encryptedContent,
    mediaUrls: mediaUrls || [],
    mediaType: mediaType || null,
    replyToId: replyTo?.id || null,
    replyToContent: encryptedReplyToContent,
    replyToAuthor: replyTo?.author || null,
    createdAt: FieldValue.serverTimestamp(),
  });

  const messageRef = await db
    .collection(COLLECTIONS.CHAT_THREADS)
    .doc(threadId)
    .collection(SUBCOLLECTIONS.MESSAGES)
    .add(messageData);

  // Update thread with last message info AND ensure sender is in participantIds
  const lastMsgText = normalizedContent ? 'New message' : (mediaUrls && mediaUrls.length > 0 ? 'Sent media' : '');
  await db.collection(COLLECTIONS.CHAT_THREADS).doc(threadId).set({
    lastMessage: lastMsgText.slice(0, 100),
    lastMessageAt: FieldValue.serverTimestamp(),
    participantIds: FieldValue.arrayUnion(finalAuthorId),
  }, { merge: true });

  const newMessage: ChatMessageData = {
    id: messageRef.id,
    threadId,
    authorId: finalAuthorId,
    authorType,
    authorName: finalAuthorName,
    authorImage: finalAuthorImage || undefined,
    content: normalizedContent,
    mediaUrls,
    mediaType,
    replyToId: replyTo?.id,
    replyToContent: replyTo?.content,
    replyToAuthor: replyTo?.author,
    createdAt: new Date().toISOString(),
  };

  // TRIGGER AI PROCESSING IN BACKGROUND
  // Strategy:
  // - Tribe threads: if isAiEnabled, respond to ALL messages
  // - Group threads: if isAiEnabled, respond to ALL messages; otherwise summon mention
  // - DM threads: only on summon mention
  // - Never respond to AI's own messages
  if (authorId !== AI_ASSISTANT_ID) {
    const lowerContent = content.toLowerCase();

    let shouldTriggerAi = false;
    let aiMode: 'tribe' | 'group' | 'dm' = 'dm';

    if (threadData?.tribeId) {
      // Tribe thread — check if AI is enabled on the tribe
      const { getTribeById } = await import('@/features/tribes/server/db');
      const tribe = await getTribeById(threadData.tribeId);
      if (tribe?.isAiEnabled) {
        shouldTriggerAi = true;
        aiMode = 'tribe';
      }
    } else if (threadData?.type === 'GROUP') {
      // Group thread — if AI is toggled on, respond to everything; otherwise summon mention
      if (threadData.isAiEnabled) {
        shouldTriggerAi = true;
        aiMode = 'group';
      } else if (containsAiSummonToken(lowerContent)) {
        shouldTriggerAi = true;
        aiMode = 'group';
      }
    } else if (threadData?.type === 'DM') {
      // DM thread — only on summon mention OR if chatting directly with the AI
      if (containsAiSummonToken(lowerContent) || threadData.participantIds?.includes(AI_ASSISTANT_ID)) {
        shouldTriggerAi = true;
        aiMode = 'dm';
      }
    }

    if (shouldTriggerAi) {
      const pendingAiMessage = await createPendingAiMessage(threadId, newMessage.id);
      processAiMessageBackground(threadId, newMessage, aiMode, pendingAiMessage.id).catch((err) => {
        console.error('[AI] Failed to process AI message in thread', threadId, ':', err);
      });
    }
  }

  return newMessage;
}

// Per-thread lock to prevent concurrent AI processing (race condition fix)
const aiProcessingLock = new Set<string>();

async function createPendingAiMessage(threadId: string, promptedByMessageId: string): Promise<ChatMessageData> {
  const db = await getAdminFirestore();
  const messageData = sanitizeForFirestore({
    threadId,
    authorId: AI_ASSISTANT_ID,
    authorType: 'BUSINESS',
    authorName: AI_ASSISTANT_NAME,
    authorImage: AI_ASSISTANT_IMAGE,
    content: '',
    mediaUrls: [],
    mediaType: null,
    aiState: 'pending',
    promptedByMessageId,
    createdAt: FieldValue.serverTimestamp(),
  });

  const messageRef = await db
    .collection(COLLECTIONS.CHAT_THREADS)
    .doc(threadId)
    .collection(SUBCOLLECTIONS.MESSAGES)
    .add(messageData);

  await db.collection(COLLECTIONS.CHAT_THREADS).doc(threadId).set({
    lastMessage: ASSISTANT_PENDING_LABEL,
    lastMessageAt: FieldValue.serverTimestamp(),
  }, { merge: true });

  return {
    id: messageRef.id,
    threadId,
    authorId: AI_ASSISTANT_ID,
    authorType: 'BUSINESS',
    authorName: AI_ASSISTANT_NAME,
    authorImage: AI_ASSISTANT_IMAGE,
    content: '',
    mediaUrls: [],
    aiState: 'pending',
    promptedByMessageId,
    createdAt: new Date().toISOString(),
  };
}

async function settleAiMessage(
  threadId: string,
  messageId: string,
  content: string,
  aiState: 'complete' | 'failed'
) {
  const db = await getAdminFirestore();
  const encryptedContent = content ? await encryptMessageContent(content) : '';

  await db.collection(COLLECTIONS.CHAT_THREADS)
    .doc(threadId)
    .collection(SUBCOLLECTIONS.MESSAGES)
    .doc(messageId)
    .set({
      content: encryptedContent,
      aiState,
      mediaUrls: [],
      mediaType: null,
    }, { merge: true });

  await db.collection(COLLECTIONS.CHAT_THREADS).doc(threadId).set({
    lastMessage: content.slice(0, 100),
    lastMessageAt: FieldValue.serverTimestamp(),
  }, { merge: true });
}

/**
 * Background processor for AI messages
 */
async function processAiMessageBackground(
  threadId: string, 
  latestMessage: ChatMessageData,
  mode: 'tribe' | 'group' | 'dm' = 'tribe',
  pendingMessageId: string
) {
  // Prevent concurrent processing on same thread
  if (aiProcessingLock.has(threadId)) {
    await settleAiMessage(threadId, pendingMessageId, ASSISTANT_BUSY_REPLY, 'failed');
    return;
  }
  aiProcessingLock.add(threadId);

  try {
    const { processAiMessage } = await import('@/ai/agent');
    
    // Get chat history
    const historyMessages = await getMessages(threadId, MESSAGE_ASSISTANT_HISTORY_LIMIT + 2);
    
    const chatHistory = historyMessages
      .filter((msg) => msg.id !== latestMessage.id && msg.id !== pendingMessageId && msg.aiState !== 'pending')
      .map((msg) => ({
      role: (msg.authorId === AI_ASSISTANT_ID) ? 'model' as const : 'user' as const,
      text: msg.content,
    }));

    // Map group mode to tribe for the AI agent (same tool access)
    const agentMode = mode === 'group' ? 'tribe' : mode;
    const aiResponseText = await processAiMessage(chatHistory, latestMessage.content, latestMessage.mediaUrls, agentMode);

    if (aiResponseText) {
      await settleAiMessage(threadId, pendingMessageId, aiResponseText, 'complete');
      return;
    }

    await settleAiMessage(threadId, pendingMessageId, ASSISTANT_FAILURE_REPLY, 'failed');
  } catch (err) {
    console.error('[AI] Background processing failed for thread', threadId, ':', err);
    await settleAiMessage(threadId, pendingMessageId, ASSISTANT_FAILURE_REPLY, 'failed');
  } finally {
    aiProcessingLock.delete(threadId);
  }
}

/**
 * Get messages for a chat thread.
 */
export async function getMessages(threadId: string, limit: number = 50): Promise<ChatMessageData[]> {
  const db = await getAdminFirestore();
  if (!threadId) return [];

  const q = db
    .collection(COLLECTIONS.CHAT_THREADS)
    .doc(threadId)
    .collection(SUBCOLLECTIONS.MESSAGES)
    .orderBy('createdAt', 'asc')
    .limit(limit);

  const snap = await q.get();

  const hydrated = await Promise.all(snap.docs.map(async (doc) => {
    const d = doc.data();
    const content = typeof d.content === 'string'
      ? await decryptMessageContent(d.content)
      : '';
    const replyToContent = typeof d.replyToContent === 'string'
      ? await decryptMessageContent(d.replyToContent)
      : undefined;

    return {
      id: doc.id,
      threadId: d.threadId,
      authorId: d.authorId,
      authorType: d.authorType,
      authorName: d.authorName,
      authorImage: d.authorImage || undefined,
      content,
      mediaUrls: d.mediaUrls || undefined,
      mediaType: d.mediaType || undefined,
      replyToId: d.replyToId || undefined,
      replyToContent,
      replyToAuthor: d.replyToAuthor || undefined,
      aiState: d.aiState || undefined,
      promptedByMessageId: d.promptedByMessageId || undefined,
      createdAt: serializeTimestamp(d.createdAt) || new Date().toISOString(),
    };
  }));

  return hydrated;
}

/**
 * Get all chat threads for a user.
 */
export async function getUserThreads(userId: string): Promise<ChatThreadData[]> {
  const db = await getAdminFirestore();
  if (!userId) return [];

  const q = db
    .collection(COLLECTIONS.CHAT_THREADS)
    .where('participantIds', 'array-contains', userId)
    .orderBy('lastMessageAt', 'desc');

  let snap;
  try {
    snap = await q.get();
  } catch {
    // If index doesn't exist yet, fall back to unordered query
    snap = await db
      .collection(COLLECTIONS.CHAT_THREADS)
      .where('participantIds', 'array-contains', userId)
      .get();
  }

  const threads = snap.docs.map((doc) => {
    const d = doc.data();
    return {
      id: doc.id,
      type: d.type,
      name: d.name,
      participantIds: d.participantIds || [],
      tribeId: d.tribeId,
      lastMessage: d.lastMessage,
      lastMessageAt: serializeTimestamp(d.lastMessageAt) || undefined,
      createdAt: serializeTimestamp(d.createdAt) || undefined,
    };
  });

  // Populate usernames for DMs
  const allParticipantIds = new Set<string>();
  for (const thread of threads) {
    if (thread.type === 'DM' && !thread.name) {
      for (const id of thread.participantIds) {
        if (id !== userId) allParticipantIds.add(id);
      }
    }
  }

  if (allParticipantIds.size > 0) {
    const userMap = await batchGetUsers(db, Array.from(allParticipantIds));
    for (const thread of threads) {
      if (thread.type === 'DM' && !thread.name) {
        const otherId = thread.participantIds.find((id: string) => id !== userId);
        if (otherId && userMap.has(otherId)) {
          thread.name = userMap.get(otherId)!.name;
        }
      }
    }
  }

  return threads as ChatThreadData[];
}

// =================================================================
// THREAD AI TOGGLE
// =================================================================

/**
 * Toggle AI enabled/disabled for a group chat thread.
 */
export async function toggleThreadAi(
  threadId: string,
  userId: string,
  enabled: boolean
): Promise<void> {
  const db = await getAdminFirestore();
  const threadRef = db.collection(COLLECTIONS.CHAT_THREADS).doc(threadId);
  const threadDoc = await threadRef.get();

  if (!threadDoc.exists) throw new Error('Thread not found.');
  const data = threadDoc.data()!;

  // Only GROUP threads can toggle AI
  if (data.type !== 'GROUP') throw new Error('AI toggle is only available for group chats.');

  // Only participants can toggle
  if (!data.participantIds?.includes(userId)) {
    throw new Error('You must be a participant to toggle AI.');
  }

  await threadRef.update({ isAiEnabled: enabled });
}

/**
 * Get basic info about a chat thread (type, isAiEnabled, etc).
 */
export async function getThreadInfo(
  threadId: string
): Promise<{ type: string; isAiEnabled: boolean; tribeId?: string } | null> {
  const db = await getAdminFirestore();
  const threadDoc = await db.collection(COLLECTIONS.CHAT_THREADS).doc(threadId).get();
  if (!threadDoc.exists) return null;

  const data = threadDoc.data()!;
  const threadType = data.type || 'DM';
  // Backward compatibility default:
  // legacy GROUP threads without `isAiEnabled` should still expose Spotlight AI.
  const isAiEnabled =
    typeof data.isAiEnabled === 'boolean'
      ? data.isAiEnabled
      : threadType === 'GROUP';

  return {
    type: threadType,
    isAiEnabled,
    tribeId: data.tribeId,
  };
}

// =================================================================
// MODERATION
// =================================================================

/**
 * Endpoint for client-side decrypted message reporting.
 * Since messages are E2E encrypted, the server cannot proactively scan them.
 * The client decrypts the message and sends the plaintext here for admin review.
 */
export async function reportMessage(
  messageId: string,
  reporterId: string,
  decryptedContent: string,
  reason: string
): Promise<void> {
  const db = await getAdminFirestore();

  if (!messageId || !reporterId || !decryptedContent) {
    throw new Error('Message ID, reporter ID, and decrypted content are required.');
  }

  const reportData = sanitizeForFirestore({
    messageId,
    reporterId,
    decryptedContent,
    reason,
    status: 'pending',
    createdAt: FieldValue.serverTimestamp(),
  });

  await db.collection('moderation_reports').add(reportData);
}

