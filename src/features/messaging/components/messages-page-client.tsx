'use client';

import { useState, useEffect, useCallback } from 'react';
import { useFirebase, useUser } from '@/shared/providers/firebase/provider';
import { useRouter } from 'next/navigation';
import { getThreadsAction } from '@/app/messages/actions';
import type { ChatThreadData } from '@/services/server/social';
import Chat from '@/components/chat';
import { Button } from '@/components/ui/button';
import { Bot, MessageCircleMore, ArrowLeft, Globe2, MessagesSquare, Loader2 } from 'lucide-react';
import dynamic from 'next/dynamic';

const NewMessageDialog = dynamic(
  () => import('./new-message-dialog').then((mod) => mod.NewMessageDialog),
  { ssr: false }
);

const NewGroupDialog = dynamic(
  () => import('./new-group-dialog').then((mod) => mod.NewGroupDialog),
  { ssr: false }
);
import { getOrCreateDmThreadAction } from '@/app/messages/actions';
import { useToast } from '@/shared/hooks/use-toast';
import { ThreadList } from './thread-list';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { collection, onSnapshot, orderBy, query, where } from 'firebase/firestore';
import { COLLECTIONS } from '@/lib/collections';

function toIsoString(value: unknown): string | undefined {
  if (!value) return undefined;
  if (typeof value === 'string') return value;

  const withToDate = value as { toDate?: () => Date };
  if (typeof withToDate.toDate === 'function') {
    return withToDate.toDate().toISOString();
  }

  return undefined;
}

function getThreadSortTime(thread: ChatThreadData): number {
  const source = thread.lastMessageAt || thread.createdAt;
  if (!source) return 0;
  const parsed = new Date(source).getTime();
  return Number.isNaN(parsed) ? 0 : parsed;
}

export function MessagesPageClient() {
  const { user, loading: isUserLoading } = useUser();
  const { firestore } = useFirebase();
  const router = useRouter();

  const [threads, setThreads] = useState<ChatThreadData[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [selectedThread, setSelectedThread] = useState<ChatThreadData | null>(null);
  const [activeTab, setActiveTab] = useState('direct');
  const { toast } = useToast();
  const [isBotLoading, setIsBotLoading] = useState(false);

  useEffect(() => {
    if (!isUserLoading && !user) {
      router.push('/signin?redirect=/messages');
    }
  }, [user, isUserLoading, router]);

  const loadThreads = useCallback(async () => {
    if (!user) return;
    setIsLoading(true);
    try {
      const idToken = await user.getIdToken();
      const result = await getThreadsAction(idToken, user.uid, 'USER');
      if (result.threads) {
        setThreads(result.threads);
      }
    } catch {
      // silently fail
    } finally {
      setIsLoading(false);
    }
  }, [user]);

  useEffect(() => {
    loadThreads();
  }, [loadThreads]);

  useEffect(() => {
    if (!user?.uid || !firestore) return;

    const threadsCollection = collection(firestore, COLLECTIONS.CHAT_THREADS);
    let unsubscribe: (() => void) | null = null;

    const subscribe = (useFallbackQuery: boolean) => {
      const threadQuery = useFallbackQuery
        ? query(threadsCollection, where('participantIds', 'array-contains', user.uid))
        : query(
            threadsCollection,
            where('participantIds', 'array-contains', user.uid),
            orderBy('lastMessageAt', 'desc')
          );

      return onSnapshot(
        threadQuery,
        (snapshot) => {
          const liveThreads: ChatThreadData[] = snapshot.docs.map((doc) => {
            const data = doc.data();
            const type = data.type === 'GROUP' || data.type === 'TRIBE' ? data.type : 'DM';

            return {
              id: doc.id,
              type,
              name: data.name,
              participantIds: Array.isArray(data.participantIds) ? data.participantIds : [],
              tribeId: data.tribeId,
              lastMessage: data.lastMessage,
              lastMessageAt: toIsoString(data.lastMessageAt),
              createdAt: toIsoString(data.createdAt),
            };
          });

          if (useFallbackQuery) {
            liveThreads.sort((a, b) => getThreadSortTime(b) - getThreadSortTime(a));
          }

          setThreads((previous) => {
            const previousNames = new Map(previous.map((thread) => [thread.id, thread.name]));
            return liveThreads.map((thread) => ({
              ...thread,
              name: thread.name || previousNames.get(thread.id),
            }));
          });

          setIsLoading(false);
        },
        (error) => {
          if (!useFallbackQuery) {
            unsubscribe?.();
            unsubscribe = subscribe(true);
            return;
          }

          console.error('Realtime thread listener failed:', error);
          setIsLoading(false);
        }
      );
    };

    unsubscribe = subscribe(false);

    return () => {
      unsubscribe?.();
    };
  }, [user?.uid, firestore]);

  if (!user) return null;

  const getThreadTitle = (thread: ChatThreadData) => {
    if (thread.name) return thread.name;
    if (thread.type === 'DM') {
      const otherId = thread.participantIds.find((id) => id !== user.uid);
      return otherId ? `Chat with ${otherId.slice(0, 8)}...` : 'Direct Message';
    }
    return 'Group Chat';
  };

  const handleThreadStarted = (thread: ChatThreadData, targetName: string) => {
    setThreads((prev) => {
      const exists = prev.find((t) => t.id === thread.id);
      if (exists) return prev;
      return [{ ...thread, name: targetName }, ...prev];
    });
    setSelectedThread({ ...thread, name: targetName });
  };

  const handleGroupCreated = (thread: ChatThreadData) => {
    setThreads((prev) => [thread, ...prev]);
    setSelectedThread(thread);
  };

  const handleStartBotDm = async () => {
    if (!user) return;
    setIsBotLoading(true);
    try {
      const idToken = await user.getIdToken();
      const result = await getOrCreateDmThreadAction(idToken, user.uid, 'ai_concierge');
      if (result.error) throw new Error(result.error);
      if (result.thread) {
        handleThreadStarted(result.thread, 'Spotlight AI');
      }
    } catch (e: unknown) {
      toast({
        title: 'Error',
        description: e instanceof Error ? e.message : 'Failed to start AI chat',
        variant: 'destructive',
      });
    } finally {
      setIsBotLoading(false);
    }
  };

  const directThreads = threads.filter(t => t.type !== 'TRIBE');
  const tribeThreads = threads.filter(t => t.type === 'TRIBE');

  return (
    <div className="flex flex-col w-full max-w-6xl mx-auto min-h-[calc(100vh-2rem)] my-2 sm:my-4 border border-border/20 rounded-2xl sm:rounded-3xl bg-background/80 backdrop-blur-2xl overflow-hidden shadow-sm">
      <header className="z-10 bg-background border-b">
        <div className="flex flex-col sm:flex-row px-4 py-4 items-center justify-between gap-4 text-center sm:text-left">
          {selectedThread ? (
            <div className="flex items-center justify-center sm:justify-start gap-2 w-full min-w-0">
              <Button variant="ghost" size="icon" onClick={() => setSelectedThread(null)} className="h-8 w-8 shrink-0 rounded-full hover:bg-muted">
                <ArrowLeft className="h-4 w-4" />
              </Button>
              <h1 className="text-lg md:text-xl font-bold tracking-tight truncate break-all">{getThreadTitle(selectedThread)}</h1>
            </div>
          ) : (
            <>
              <h1 className="text-xl md:text-2xl font-bold tracking-tight text-primary flex items-center justify-center sm:justify-start gap-2 w-full sm:w-auto break-words">
                <MessageCircleMore className="h-6 w-6" /> Messages
              </h1>
              <div className="flex flex-wrap items-center justify-center sm:justify-end gap-2 w-full sm:w-auto">
                <Button 
                  size="sm" 
                  variant="default" 
                  className="bg-gradient-to-r from-purple-500 to-indigo-600 hover:from-purple-600 hover:to-indigo-700 text-white shadow-md bubbly-interaction"
                  onClick={handleStartBotDm}
                  disabled={isBotLoading}
                >
                  {isBotLoading ? <Loader2 className="h-4 w-4 mr-1 animate-spin" /> : <Bot className="h-4 w-4 mr-1" />}
                  Ask Local Guide
                </Button>
                <NewMessageDialog onThreadStarted={handleThreadStarted} />
                <NewGroupDialog onGroupCreated={handleGroupCreated} />
              </div>
            </>
          )}
        </div>
      </header>

      {selectedThread ? (
        <div className="w-full h-[calc(100dvh-64px)] min-h-0">
          <Chat threadId={selectedThread.id} title={getThreadTitle(selectedThread)} />
        </div>
      ) : (
        <div className="p-4">
          <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
            <TabsList className="grid w-full grid-cols-2 mb-4 bg-muted p-1 rounded-xl">
              <TabsTrigger value="direct" className="rounded-lg data-[state=active]:bg-background data-[state=active]:shadow-sm transition-all font-semibold flex items-center gap-2">
                <MessagesSquare className="h-4 w-4" /> Direct & Groups
              </TabsTrigger>
              <TabsTrigger value="tribe" className="rounded-lg data-[state=active]:bg-background data-[state=active]:shadow-sm transition-all font-semibold flex items-center gap-2">
                <Globe2 className="h-4 w-4" /> Tribes
              </TabsTrigger>
            </TabsList>
            
            <TabsContent value="direct" className="animate-in fade-in slide-in-from-bottom-2 duration-300 m-0">
              <div className="bg-card border rounded-xl overflow-hidden shadow-sm">
                <ThreadList
                  threads={directThreads}
                  isLoading={isLoading}
                  onSelectThread={setSelectedThread}
                  getThreadTitle={getThreadTitle}
                  variant="list"
                />
              </div>
            </TabsContent>
            
            <TabsContent value="tribe" className="animate-in fade-in slide-in-from-bottom-2 duration-300 m-0">
              <ThreadList
                threads={tribeThreads}
                isLoading={isLoading}
                onSelectThread={setSelectedThread}
                getThreadTitle={getThreadTitle}
                variant="cards"
              />
            </TabsContent>
          </Tabs>
        </div>
      )}
    </div>
  );
}

