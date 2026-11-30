
'use client';

import { useState, useEffect, useRef, useMemo } from 'react';
import { useFirebase, useUser } from '@/shared/providers/firebase/provider';
import { useOptionalActor } from '@/shared/providers/actor-context';
import { sendMessageAction } from '@/app/messages/actions';
import type { ChatMessageData, ChatThreadData } from '@/services/server/social';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Send, Loader2, X, Reply, Lock, ShieldCheck } from 'lucide-react';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { cn } from '@/shared/utils';
import { collection, query, orderBy, limit as firestoreLimit, doc, updateDoc } from 'firebase/firestore';
import { useCollection } from '@/shared/providers/firebase/firestore/use-collection';
import { useDoc } from '@/shared/providers/firebase/firestore/use-doc';
import { COLLECTIONS, SUBCOLLECTIONS } from '@/lib/collections';
import { decryptMessageContent, isEncryptedContent } from '@/shared/utils/message-crypto';
import { AiLoadingBubble } from './ai-loading-bubble';

export function ChatRoom({ threadId }: { threadId: string }) {
  const { user } = useUser();
  const { firestore } = useFirebase();
  const actorContext = useOptionalActor();
  const activeActor = actorContext?.activeActor;
  
  const [newMessage, setNewMessage] = useState('');
  const [replyTo, setReplyTo] = useState<ChatMessageData | null>(null);
  const [isSending, setIsSending] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);

  const messagesQuery = useMemo(() => {
    if (!firestore || !threadId) return null;
    return query(
      collection(firestore, COLLECTIONS.CHAT_THREADS, threadId, SUBCOLLECTIONS.MESSAGES),
      orderBy('createdAt', 'desc'),
      firestoreLimit(50)
    );
  }, [firestore, threadId]);

  const { data: rawMessages, isLoading } = useCollection<ChatMessageData>(messagesQuery, { suppressGlobalError: true });

  const threadDocRef = useMemo(() => {
    if (!firestore || !threadId) return null;
    return doc(firestore, COLLECTIONS.CHAT_THREADS, threadId);
  }, [firestore, threadId]);

  const { data: thread } = useDoc<ChatThreadData>(threadDocRef, { suppressGlobalError: true });

  const typingUserIds = useMemo(() => {
    if (!thread?.typing) return [];
    const now = Date.now();
    return Object.entries(thread.typing as Record<string, number>)
      .filter(([id, timestamp]) => id !== user?.uid && (now - timestamp) < 4000)
      .map(([id]) => id);
  }, [thread?.typing, user?.uid]);

  const lastTypingTime = useRef<number>(0);
  const handleTyping = (e: React.ChangeEvent<HTMLInputElement>) => {
    setNewMessage(e.target.value);
    if (!firestore || !user?.uid || !threadId) return;
    
    const now = Date.now();
    if (now - lastTypingTime.current > 2500) {
      lastTypingTime.current = now;
      updateDoc(doc(firestore, COLLECTIONS.CHAT_THREADS, threadId), {
        [`typing.${user.uid}`]: now
      }).catch(() => {});
    }
  };

  // Decrypt messages client-side
  const [decryptedMap, setDecryptedMap] = useState<Record<string, { text: string; wasEncrypted: boolean }>>();

  useEffect(() => {
    if (!rawMessages) return;
    const decryptAll = async () => {
      const map: Record<string, { text: string; wasEncrypted: boolean }> = {};
      for (const msg of rawMessages) {
        const wasEncrypted = isEncryptedContent(msg.content);
        if (wasEncrypted) {
          try {
            map[msg.id] = { text: await decryptMessageContent(msg.content), wasEncrypted: true };
          } catch {
            map[msg.id] = { text: '[Decryption failed]', wasEncrypted: true };
          }
        } else {
          map[msg.id] = { text: msg.content, wasEncrypted: false };
        }
      }
      setDecryptedMap(map);
    };
    decryptAll();
  }, [rawMessages]);

  const messages = useMemo(() => {
      if (!rawMessages) return [];
      return [...rawMessages].reverse();
  }, [rawMessages]);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages]);

  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newMessage.trim() || !activeActor || isSending) return;

    setIsSending(true);
    try {
        const idToken = await user!.getIdToken();
        const result = await sendMessageAction(
            idToken,
            threadId,
            activeActor.id,
            activeActor.type as 'USER' | 'BUSINESS',
            activeActor.name || 'Unknown',
            newMessage,
            undefined, // authorImage
            undefined, // mediaUrls
            undefined, // mediaType
            replyTo ? {
                id: replyTo.id,
                content: replyTo.content,
                author: replyTo.authorName
            } : undefined
        );
        if (result.message) {
            setNewMessage('');
            setReplyTo(null);
        }
    } finally {
        setIsSending(false);
    }
  };

  return (
    <div className="flex flex-col h-full border rounded-xl bg-background overflow-hidden relative">
      <div 
        ref={scrollRef}
        className="flex-1 overflow-y-auto p-4 space-y-6"
      >
        {isLoading ? (
            <div className="flex justify-center py-10">
                <Loader2 className="h-6 w-6 animate-spin text-primary" />
            </div>
        ) : messages.map((msg) => {
            const isMe = msg.authorId === user?.uid;
            const isAi = msg.authorId === 'ai_concierge' || msg.authorId === 'system';
            const isAiPending = isAi && msg.aiState === 'pending';
            return (
                <div key={msg.id} className={cn("flex flex-col group", isMe ? "items-end" : "items-start")}>
                    <div className={cn("flex gap-2 max-w-[85%]", isMe ? "flex-row-reverse" : "")}>
                        <Avatar className="h-7 w-7 shrink-0 mt-auto">
                            <AvatarFallback className={cn(
                                "text-[10px] font-bold",
                                isAi ? "bg-[#0a0a0f] text-purple-400" : "bg-primary/10 text-primary"
                            )}>
                                {msg.authorName?.charAt(0) || '?'}
                            </AvatarFallback>
                        </Avatar>
                        <div className="flex flex-col gap-1">
                            {msg.replyToId && (
                                <div className={cn(
                                    "text-[12px] px-3 py-1.5 rounded-t-xl border-l-2 italic line-clamp-1 mb-[-8px] opacity-80",
                                    isAi
                                        ? "border-purple-400/40"
                                        : "bg-muted border-primary/40 text-muted-foreground",
                                    isMe ? "mr-2 ml-auto" : "ml-2 mr-auto"
                                )}
                                style={isAi ? { background: 'rgba(124,58,237,0.1)', color: '#a78bfa' } : undefined}
                                >
                                    <span className="font-bold not-italic mr-1">{msg.replyToAuthor}:</span>
                                    {msg.replyToContent}
                                </div>
                            )}
                            <div
                                className={cn(
                                    "p-3 rounded-2xl text-[14px] relative",
                                    isAi
                                        ? "rounded-tl-none"
                                        : isMe
                                            ? "rounded-tr-none"
                                            : "bg-muted rounded-tl-none"
                                )}
                                style={
                                    isAi
                                        ? { background: '#0a0a0f', color: '#a78bfa' }
                                        : isMe
                                            ? { background: '#ffffff', color: '#7c3aed', boxShadow: '0 1px 3px rgba(124,58,237,0.12)' }
                                            : undefined
                                }
                            >
                                {isAiPending ? (
                                    <AiLoadingBubble />
                                ) : (
                                    <p className="leading-relaxed">{decryptedMap?.[msg.id]?.text ?? msg.content}</p>
                                )}
                                
                                {/* Encryption indicator */}
                                {!isAiPending && decryptedMap?.[msg.id]?.wasEncrypted && (
                                    <span className="inline-flex items-center gap-0.5 mt-1 opacity-60" title="End-to-end encrypted">
                                        <Lock className="h-2.5 w-2.5 text-green-500" />
                                        <span className="text-[9px] text-green-500 font-medium">Encrypted</span>
                                    </span>
                                )}
                                
                                <button 
                                    onClick={() => setReplyTo(msg)}
                                    className={cn(
                                        "absolute top-1/2 -translate-y-1/2 opacity-0 group-hover:opacity-100 transition-opacity p-1.5 hover:bg-muted rounded-full text-muted-foreground hover:text-primary",
                                        isMe ? "-left-10" : "-right-10"
                                    )}
                                    disabled={isAiPending}
                                    title="Reply"
                                >
                                    <Reply className="h-4 w-4" />
                                </button>
                            </div>
                        </div>
                    </div>
                    <span
                        className="text-[10px] mt-1 px-10"
                        style={isAi ? { color: '#7c3aed' } : isMe ? { color: '#9333ea' } : undefined}
                    >
                        {msg.authorName}
                    </span>
                </div>
            );
        })}
      </div>
      
      {typingUserIds.length > 0 && (
        <div className="absolute bottom-20 left-4 text-[11px] text-muted-foreground animate-pulse italic bg-background/80 backdrop-blur-sm px-2 py-1 rounded-md border border-border/50">
          {typingUserIds.length === 1 ? 'Someone is typing...' : 'Several people are typing...'}
        </div>
      )}
      
      <div className="border-t p-4 bg-background z-10 relative">
        {/* E2E encryption banner */}
        <div className="flex items-center justify-center gap-1.5 mb-3 text-[10px] text-muted-foreground/60">
          <ShieldCheck className="h-3 w-3" />
          <span>Messages are end-to-end encrypted</span>
        </div>
        {replyTo && (
            <div className="mb-3 p-2 px-3 bg-muted rounded-xl flex items-center justify-between animate-in slide-in-from-bottom-2 duration-200">
                <div className="min-w-0 flex-1">
                    <p className="text-[10px] font-bold text-primary uppercase tracking-wider mb-0.5">Replying to {replyTo.authorName}</p>
                    <p className="text-[13px] text-muted-foreground truncate italic">&ldquo;{replyTo.content}&rdquo;</p>
                </div>
                <Button variant="ghost" size="icon" className="h-6 w-6 shrink-0" onClick={() => setReplyTo(null)}>
                    <X className="h-3 w-3" />
                </Button>
            </div>
        )}
        <form onSubmit={handleSendMessage} className="flex gap-2 items-center">
            <Input 
                placeholder="Type your message..." 
                value={newMessage}
                onChange={handleTyping}
                className="rounded-2xl bg-muted border-none focus-visible:ring-1 text-[14px] h-11"
            />
            <Button size="icon" className="rounded-xl shrink-0 h-11 w-11 shadow-sm shadow-primary/20" disabled={isSending || !newMessage.trim()}>
                {isSending ? <Loader2 className="h-5 w-5 animate-spin" /> : <Send className="h-5 w-5" />}
            </Button>
        </form>
      </div>
    </div>
  );
}

