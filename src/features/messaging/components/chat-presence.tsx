'use client';

import { useMemo } from 'react';
import { doc } from 'firebase/firestore';
import { useDoc } from '@/shared/providers/firebase/firestore/use-doc';
import { useFirebase, useUser } from '@/shared/providers/firebase/provider';
import { COLLECTIONS } from '@/lib/collections';
import type { ChatThreadData } from '@/services/server/social';

export function ChatPresence({ threadId }: { threadId: string }) {
  const { firestore } = useFirebase();
  const { user } = useUser();

  const threadRef = useMemo(() => {
    if (!firestore || !threadId) return null;
    return doc(firestore, COLLECTIONS.CHAT_THREADS, threadId);
  }, [firestore, threadId]);

  const { data: thread } = useDoc<ChatThreadData>(threadRef, { suppressGlobalError: true });

  const otherUserId = useMemo(() => {
    if (thread?.type === 'DM' && thread.participantIds && user?.uid) {
      return thread.participantIds.find(id => id !== user.uid);
    }
    return null;
  }, [thread, user?.uid]);

  const otherUserRef = useMemo(() => {
    if (!firestore || !otherUserId) return null;
    return doc(firestore, COLLECTIONS.USERS, otherUserId);
  }, [firestore, otherUserId]);

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data: otherUser } = useDoc<any>(otherUserRef, { suppressGlobalError: true });

  const isOnline = useMemo(() => {
    if (!otherUser?.lastSeenAt) return false;
    const lastSeenTime = otherUser.lastSeenAt?.toMillis 
      ? otherUser.lastSeenAt.toMillis() 
      : new Date(otherUser.lastSeenAt).getTime();
    return (Date.now() - lastSeenTime) < 90000; // Active within last 90 seconds
  }, [otherUser]);

  if (!otherUserId || !isOnline) return null;

  return (
    <span className="flex items-center gap-1.5 ml-2 bg-green-500/10 px-1.5 py-0.5 rounded-full">
      <span className="h-1.5 w-1.5 rounded-full bg-green-500 animate-pulse" />
      <span className="text-[10px] font-semibold text-green-600 dark:text-green-400">Online</span>
    </span>
  );
}

