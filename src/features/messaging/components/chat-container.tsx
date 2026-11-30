'use client';

import { useState, useEffect } from 'react';
import { useOptionalActor } from '@/shared/providers/actor-context';
import { useUser, useFirebase } from '@/shared/providers/firebase/provider';
import { useToast } from '@/shared/hooks/use-toast';
import { sendMessageAction, getThreadInfoAction, toggleThreadAiAction } from '@/app/messages/actions';
import { uploadChatMedia } from '@/shared/utils/media-upload';
import { decryptMessageContent } from '@/shared/utils/message-crypto';
import type { ChatMessageData } from '@/services/server/social';
import { collection, query, orderBy, onSnapshot, limit } from 'firebase/firestore';
import { COLLECTIONS, SUBCOLLECTIONS } from '@/lib/collections';

import { ChatHeader } from './chat-header';
import { ChatMessageList } from './chat-message-list';
import { ChatInput } from './chat-input';

export function ChatContainer({ threadId, title }: { threadId: string; title: string }) {
  const actorContext = useOptionalActor();
  const activeActor = actorContext?.activeActor ?? null;
  const { user: firebaseUser } = useUser();
  const { firestore, storage } = useFirebase();
  const { toast } = useToast();

  const [messages, setMessages] = useState<ChatMessageData[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isSending, setIsSending] = useState(false);
  const [isUploading, setIsUploading] = useState(false);

  // Reply state
  const [replyingTo, setReplyingTo] = useState<ChatMessageData | null>(null);

  // Thread AI state
  const [threadType, setThreadType] = useState<string | null>(null);
  const [threadAiEnabled, setThreadAiEnabled] = useState(false);
  const [isTogglingAi, setIsTogglingAi] = useState(false);

  // Real-time listener for messages
  useEffect(() => {
    if (!threadId || !firestore) return;

    setIsLoading(true);
    const messagesRef = collection(firestore, COLLECTIONS.CHAT_THREADS, threadId, SUBCOLLECTIONS.MESSAGES);
    const q = query(messagesRef, orderBy('createdAt', 'asc'), limit(100));

    const unsubscribe = onSnapshot(q, async (snapshot) => {
      const msgs = await Promise.all(snapshot.docs.map(async (doc) => {
        const d = doc.data();
        const content = typeof d.content === 'string' ? await decryptMessageContent(d.content) : '';
        const replyToContent = typeof d.replyToContent === 'string'
          ? await decryptMessageContent(d.replyToContent)
          : undefined;

        return {
          id: doc.id,
          ...d,
          content,
          replyToContent,
          // Handle Firestore timestamps and fallback to string
          createdAt: d.createdAt?.toDate?.()?.toISOString() || d.createdAt || new Date().toISOString()
        } as ChatMessageData;
      }));
      setMessages(msgs);
      setIsLoading(false);
    }, (error) => {
      console.error("Chat listener error:", error);
      setIsLoading(false);
    });

    return () => unsubscribe();
  }, [threadId, firestore]);

  // Fetch thread info to determine type and AI status
  useEffect(() => {
    async function fetchThreadInfo() {
      if (!threadId || !activeActor || !firebaseUser) return;
      const idToken = await firebaseUser.getIdToken();
      const result = await getThreadInfoAction(idToken, threadId, activeActor.id, activeActor.type as 'USER' | 'BUSINESS');
      if (result.info) {
        setThreadType(result.info.type);
        setThreadAiEnabled(result.info.isAiEnabled);
      }
    }
    fetchThreadInfo();
  }, [threadId, activeActor, firebaseUser]);

  const handleToggleAi = async (checked: boolean) => {
    if (!activeActor || !firebaseUser) return;
    setIsTogglingAi(true);
    setThreadAiEnabled(checked);
    try {
      const idToken = await firebaseUser.getIdToken();
      const result = await toggleThreadAiAction(idToken, threadId, activeActor.id, checked);
      if (result.error) {
        setThreadAiEnabled(!checked);
        toast({ title: 'Error', description: result.error, variant: 'destructive' });
      }
    } catch {
      setThreadAiEnabled(!checked);
      toast({ title: 'Error', description: 'Failed to toggle AI', variant: 'destructive' });
    }
    setIsTogglingAi(false);
  };

  const handleSendMessage = async (
    content: string,
    mediaFile: File | null,
    mediaType: 'image' | 'video' | 'audio' | null,
    mediaPreview: string | null,
    currentReplyTo: ChatMessageData | null
  ) => {
    if ((!content.trim() && !mediaFile) || !activeActor || isSending || !firebaseUser) return;

    setIsSending(true);

    // Build optimistic message
    const optimisticMsg: ChatMessageData = {
      id: `temp-${Date.now()}`,
      threadId,
      authorId: activeActor.id,
      authorType: activeActor.type as 'USER' | 'BUSINESS',
      authorName: activeActor.name,
      authorImage: activeActor.image,
      content,
      mediaUrls: mediaPreview && mediaType === 'image' ? [mediaPreview] : undefined,
      mediaType: mediaType || undefined,
      replyToId: currentReplyTo?.id,
      replyToContent: currentReplyTo?.content,
      replyToAuthor: currentReplyTo?.authorName,
      createdAt: new Date().toISOString(),
    };
    setMessages((prev) => [...prev, optimisticMsg]);

    try {
      let uploadedUrls: string[] | undefined;
      if (mediaFile) {
        if (!storage) throw new Error('Firebase Storage not initialized');
        setIsUploading(true);
        const url = await uploadChatMedia(storage, threadId, mediaFile);
        uploadedUrls = [url];
        setIsUploading(false);
      }

      const replyPayload = currentReplyTo
        ? { id: currentReplyTo.id, content: currentReplyTo.content, author: currentReplyTo.authorName }
        : undefined;

      const idToken = await firebaseUser.getIdToken();
      const result = await sendMessageAction(
        idToken,
        threadId,
        activeActor.id,
        activeActor.type,
        activeActor.name,
        content,
        activeActor.image,
        uploadedUrls,
        mediaType || undefined,
        replyPayload
      );

      if (result.error) {
        throw new Error(result.error);
      }
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
    } catch (error: any) {
      setMessages((prev) => prev.filter((m) => m.id !== optimisticMsg.id));
      toast({ 
        title: 'Message not sent', 
        description: error.message || 'Something went wrong', 
        variant: 'destructive' 
      });
      setIsUploading(false);
    } finally {
      setIsSending(false);
    }
  };

  return (
    <div className="flex flex-col h-full min-h-[400px] rounded-3xl bg-background shadow-sm overflow-hidden">
      <ChatHeader
        title={title}
        threadType={threadType}
        activeActor={activeActor}
        threadAiEnabled={threadAiEnabled}
        isTogglingAi={isTogglingAi}
        onToggleAi={handleToggleAi}
        threadId={threadId}
      />
      <ChatMessageList
        messages={messages}
        isLoading={isLoading}
        activeActor={activeActor}
        setReplyingTo={setReplyingTo}
      />
      <ChatInput
        replyingTo={replyingTo}
        setReplyingTo={setReplyingTo}
        threadType={threadType}
        threadAiEnabled={threadAiEnabled}
        activeActor={activeActor}
        isBusy={isSending}
        isUploading={isUploading}
        onSendMessage={handleSendMessage}
      />
    </div>
  );
}

