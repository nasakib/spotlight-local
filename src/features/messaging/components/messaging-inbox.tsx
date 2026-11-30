
'use client';

import { useState, useEffect, useMemo } from 'react';
import { useUser, useFirebase } from '@/shared/providers/firebase/provider';
import { useOptionalActor } from '@/shared/providers/actor-context';
import { getThreadsAction } from '@/app/messages/actions';
import type { ChatThreadData } from '@/services/server/social';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { MessageSquare, Plus } from 'lucide-react';
import { formatDistanceToNow } from 'date-fns';
import { ChatRoom } from './chat-room';
import { Skeleton } from '@/components/ui/skeleton';
import { collection, query, where, orderBy } from 'firebase/firestore';
import { useCollection } from '@/shared/providers/firebase/firestore/use-collection';
import { COLLECTIONS } from '@/lib/collections';

export function MessagingInbox() {
  const { user } = useUser();
  const { firestore } = useFirebase();
  const actorContext = useOptionalActor();
  const activeActor = actorContext?.activeActor;
  
  const [threads, setThreads] = useState<ChatThreadData[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [selectedThreadId, setSelectedThreadId] = useState<string | null>(null);

  const threadsQuery = useMemo(() => {
    if (!firestore || !activeActor) return null;
    return query(
      collection(firestore, COLLECTIONS.CHAT_THREADS),
      where('participantIds', 'array-contains', activeActor.id),
      orderBy('lastMessageAt', 'desc')
    );
  }, [firestore, activeActor]);

  const { data: rawThreads } = useCollection<ChatThreadData>(threadsQuery, { suppressGlobalError: true });

  useEffect(() => {
    let isMounted = true;
    const loadThreads = async () => {
            if (!activeActor || !user) return;
            const idToken = await user.getIdToken();
            const result = await getThreadsAction(idToken, activeActor.id, activeActor.type as 'USER' | 'BUSINESS');
      if (result.threads && isMounted) {
        setThreads(result.threads);
        setIsLoading(false);
      }
    };
    // Re-fetch hydrated threads whenever rawThreads changes from Firestore stream
    loadThreads();
    return () => { isMounted = false; };
    }, [rawThreads, activeActor, user]);

  if (!user) return <div className="p-10 text-center">Please sign in to view messages.</div>;

  if (selectedThreadId) {
      return (
          <div className="flex flex-col h-[600px]">
              <Button variant="ghost" className="w-fit mb-2" onClick={() => setSelectedThreadId(null)}>
                  ← Back to Inbox
              </Button>
              <ChatRoom threadId={selectedThreadId} />
          </div>
      );
  }

  return (
    <Card className="w-full max-w-2xl mx-auto shadow-none border-0 sm:border">
      <CardHeader className="flex flex-row items-center justify-between border-b py-4">
        <CardTitle className="text-xl font-bold flex items-center gap-2">
            <MessageSquare className="h-5 w-5" /> Messages
        </CardTitle>
        <Button size="icon" variant="ghost" className="rounded-full">
            <Plus className="h-5 w-5" />
        </Button>
      </CardHeader>
      <CardContent className="p-0">
        {isLoading ? (
            <div className="p-4 space-y-4">
                <Skeleton className="h-16 w-full" />
                <Skeleton className="h-16 w-full" />
                <Skeleton className="h-16 w-full" />
            </div>
        ) : threads.length === 0 ? (
            <div className="py-20 text-center text-muted-foreground">
                <p className="text-lg font-medium">No messages yet</p>
                <p className="text-sm">Start a conversation with someone local!</p>
            </div>
        ) : (
            <div className="divide-y">
                {threads.map((thread) => {
                    const name = thread.name || thread.type || 'Chat';

                    return (
                        <div 
                            key={thread.id} 
                            className="p-4 hover:bg-muted cursor-pointer transition-colors flex gap-3"
                            onClick={() => setSelectedThreadId(thread.id)}
                        >
                            <Avatar className="h-12 w-12 shrink-0">
                                <AvatarFallback>{name.charAt(0)}</AvatarFallback>
                            </Avatar>
                            <div className="flex-1 min-w-0">
                                <div className="flex justify-between items-start">
                                    <p className="font-bold truncate">{name}</p>
                                    {thread.lastMessageAt && (
                                        <span className="text-xs text-muted-foreground shrink-0">
                                            {formatDistanceToNow(new Date(thread.lastMessageAt), { addSuffix: false })}
                                        </span>
                                    )}
                                </div>
                                <p className="text-sm text-muted-foreground truncate">
                                    {thread.lastMessage || 'No messages yet'}
                                </p>
                            </div>
                        </div>
                    );
                })}
            </div>
        )}
      </CardContent>
    </Card>
  );
}

