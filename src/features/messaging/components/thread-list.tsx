'use client';

import type { ChatThreadData } from '@/services/server/social';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { Users, MessageSquare, ChevronRight, Globe2 } from 'lucide-react';
import { formatDistanceToNow } from 'date-fns';
import { Skeleton } from '@/components/ui/skeleton';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card';
import { cn } from '@/shared/utils';

interface ThreadListProps {
  threads: ChatThreadData[];
  isLoading: boolean;
  onSelectThread: (thread: ChatThreadData) => void;
  getThreadTitle: (thread: ChatThreadData) => string;
  variant?: 'list' | 'cards';
}

export function ThreadList({ threads, isLoading, onSelectThread, getThreadTitle, variant = 'list' }: ThreadListProps) {
  if (isLoading) {
    return (
      <div className={cn("p-4", variant === 'cards' ? "grid grid-cols-1 md:grid-cols-2 gap-4" : "space-y-4")}>
        {[1, 2, 3].map((i) => (
          <div key={i} className={cn("flex items-center gap-3", variant === 'cards' && "border rounded-xl p-4 bg-card")}>
            <Skeleton className="h-12 w-12 rounded-full shrink-0" />
            <div className="space-y-2 flex-1">
              <Skeleton className="h-4 w-32" />
              <Skeleton className="h-3 w-48" />
            </div>
          </div>
        ))}
      </div>
    );
  }

  if (threads.length === 0) {
    return (
      <div className="text-center py-20 px-6">
        <div className="mx-auto h-14 w-14 rounded-full bg-primary/10 flex items-center justify-center mb-4">
          {variant === 'cards' ? <Globe2 className="h-7 w-7 text-primary" /> : <MessageSquare className="h-7 w-7 text-primary" />}
        </div>
        <h2 className="text-lg font-semibold">{variant === 'cards' ? 'No Tribe Chats' : 'No Messages Yet'}</h2>
        <p className="text-sm text-muted-foreground mt-2 max-w-xs mx-auto">
          {variant === 'cards' ? 'Join a tribe to start chatting with locals.' : 'Start a conversation by tapping New Message above.'}
        </p>
      </div>
    );
  }

  if (variant === 'cards') {
    return (
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {threads.map((thread) => (
          <Card 
            key={thread.id} 
            className="group cursor-pointer hover:border-primary/50 transition-colors shadow-sm overflow-hidden relative"
            onClick={() => onSelectThread(thread)}
          >
            <div className="absolute top-0 left-0 w-1 h-full bg-primary/20 group-hover:bg-primary transition-colors" />
            <CardHeader className="pb-3 pt-4 px-5">
              <div className="flex items-center justify-between">
                <CardTitle className="text-base font-bold text-primary flex items-center gap-2 truncate">
                  <Globe2 className="h-4 w-4 shrink-0 text-muted-foreground" />
                  <span className="truncate">{getThreadTitle(thread)}</span>
                </CardTitle>
                <div className="bg-muted group-hover:bg-primary/10 p-1.5 rounded-full transition-colors shrink-0">
                    <ChevronRight className="h-4 w-4 text-muted-foreground group-hover:text-primary" />
                </div>
              </div>
            </CardHeader>
            <CardContent className="px-5 pb-4">
              <div className="bg-muted rounded-lg p-3">
                <div className="flex items-baseline justify-between gap-2 mb-1">
                    <span className="text-xs font-semibold text-muted-foreground">Latest Message</span>
                    {thread.lastMessageAt && (
                      <span className="text-[10px] text-muted-foreground font-medium shrink-0">
                        {formatDistanceToNow(new Date(thread.lastMessageAt), { addSuffix: true })}
                      </span>
                    )}
                </div>
                {thread.lastMessage ? (
                  <p className="text-sm font-medium truncate">{thread.lastMessage}</p>
                ) : (
                  <p className="text-sm text-muted-foreground/60 italic">No messages yet</p>
                )}
              </div>
            </CardContent>
          </Card>
        ))}
      </div>
    );
  }

  return (
    <div className="divide-y divide-border/50">
      {threads.map((thread) => (
        <button
          key={thread.id}
          className="w-full flex items-center gap-4 px-4 py-4 hover:bg-muted active:bg-muted transition-colors text-left focus-visible:outline-none focus-visible:bg-muted"
          onClick={() => onSelectThread(thread)}
        >
          <Avatar className="h-12 w-12 ring-2 ring-border/40 shrink-0">
            <AvatarFallback className="bg-primary/10 text-primary font-bold">
              {thread.type === 'GROUP' || thread.type === 'TRIBE' ? (
                <Users className="h-5 w-5" />
              ) : (
                getThreadTitle(thread).charAt(0)
              )}
            </AvatarFallback>
          </Avatar>
          <div className="flex-1 min-w-0">
            <div className="flex items-baseline justify-between gap-2">
              <p className="font-bold text-[15px] truncate text-foreground/90">{getThreadTitle(thread)}</p>
              {thread.lastMessageAt && (
                <span className="text-[11px] font-medium text-muted-foreground shrink-0">
                  {formatDistanceToNow(new Date(thread.lastMessageAt), { addSuffix: false })}
                </span>
              )}
            </div>
            {thread.lastMessage ? (
              <p className="text-[13px] text-muted-foreground truncate mt-1">{thread.lastMessage}</p>
            ) : (
              <p className="text-[13px] text-muted-foreground/60 italic mt-1">No messages yet</p>
            )}
          </div>
        </button>
      ))}
    </div>
  );
}

