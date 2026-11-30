
'use client';

import { useState, useEffect, useRef } from 'react';
import type { ChatMessage, PublicPlan } from '@/lib/types';
import { useFirebase } from '@/shared/providers/firebase/provider';
import { collection, query, orderBy, onSnapshot, Timestamp } from 'firebase/firestore';
import { addChatMessageToPlan } from '@/services/server/firestore/public-plans';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { SendHorizonal } from 'lucide-react';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';
import { formatDistanceToNow } from 'date-fns';
import { cn } from '@/shared/utils';
import { User } from 'firebase/auth';
import { useToast } from '@/shared/hooks/use-toast';
import { decryptMessageContent } from '@/shared/utils/message-crypto';
import { RichTextParser } from '@/components/rich-text-parser';

function ContentViewer({
  open,
  onOpenChange,
  content,
  title,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  content: string | null;
  title?: string;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl w-[96vw] max-h-[85vh] p-6 flex flex-col">
        <DialogTitle className="text-sm font-semibold">{title || 'Message Content'}</DialogTitle>
        <div className="flex-1 overflow-y-auto mt-4 p-4 rounded-md border bg-muted">
          <p className="whitespace-pre-wrap break-words text-sm leading-relaxed text-foreground">{content}</p>
        </div>
      </DialogContent>
    </Dialog>
  );
}

interface PlanChatProps {
  plan: PublicPlan;
  currentUser: User | null;
}

export default function PlanChat({ plan, currentUser }: PlanChatProps) {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [newMessage, setNewMessage] = useState('');
  const [loading, setLoading] = useState(true);
  const [isSending, setIsSending] = useState(false);
  const [textViewerOpen, setTextViewerOpen] = useState(false);
  const [textViewerContent, setTextViewerContent] = useState<{ text: string; authorName: string } | null>(null);
  const { db } = useFirebase();
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const { toast } = useToast();

  useEffect(() => {
    if (!plan?.id || typeof plan.id !== 'string' || plan.id.trim() === '' || !db) {
      setLoading(false);
      return;
    }

    setLoading(true);
    const messagesRef = collection(db, 'publicPlans', plan.id, 'chat');
    const q = query(messagesRef, orderBy('createdAt', 'asc'));

    const unsubscribe = onSnapshot(q, async (querySnapshot) => {
      const loadedMessages = await Promise.all(querySnapshot.docs.map(async (doc) => {
        const data = doc.data();
        const createdAt = data.createdAt;
        const text = typeof data.text === 'string' ? await decryptMessageContent(data.text) : '';
        return {
          id: doc.id,
          ...data,
          text,
          createdAt: createdAt instanceof Timestamp ? createdAt.toDate() : (createdAt ? new Date(createdAt) : new Date()),
        } as ChatMessage;
      }));
      setMessages(loadedMessages);
      setLoading(false);
    }, () => {
        setLoading(false);
    });

    return () => unsubscribe();
  }, [plan.id, db]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedMessage = newMessage.trim();
    if (!trimmedMessage || !currentUser || !plan?.id) return;

    setIsSending(true);
    const messageData: Omit<ChatMessage, 'id' | 'createdAt'> = {
      userId: currentUser.uid,
      userName: currentUser.displayName || 'User',
      userPhotoURL: currentUser.photoURL || null,
      text: trimmedMessage,
    };

    try {
      setNewMessage('');
      await addChatMessageToPlan(plan.id, messageData);
    } catch (error) {
      setNewMessage(trimmedMessage);
      toast({
        title: 'Unable to send message',
        description: error instanceof Error ? error.message : 'Please try again.',
        variant: 'destructive',
      });
    } finally {
      setIsSending(false);
    }
  };

  const isParticipant = currentUser && plan && (plan.participants.some(p => p.userId === currentUser.uid) || plan.proposer.userId === currentUser.uid);

  const openTextViewer = (text: string, authorName: string) => {
    setTextViewerContent({ text, authorName });
    setTextViewerOpen(true);
  };

  return (
    <div className="flex flex-col h-[70vh]">
      <ContentViewer
        open={textViewerOpen}
        onOpenChange={setTextViewerOpen}
        content={textViewerContent?.text || null}
        title={textViewerContent ? `Message from ${textViewerContent.authorName}` : undefined}
      />
        <header className="p-4 border-b">
            <h2 className="font-semibold text-lg">{plan.publicTitle}</h2>
            <p className="text-sm text-muted-foreground">{plan.participants.length} / {plan.maxAttendees} participants</p>
        </header>

      <div className="flex-1 overflow-y-auto p-4 space-y-4">
        {loading && <p>Loading chat...</p>}
        {!loading && messages.map((msg, index) => {
          const isCurrentUser = msg.userId === currentUser?.uid;
          const isSystemMessage = msg.userId === 'system';
          const prevMessage = messages[index - 1];
          const showAvatar = !prevMessage || prevMessage.userId !== msg.userId;

          if (isSystemMessage) {
              return (
                  <div key={msg.id} className="text-center text-xs text-muted-foreground py-2">
                    {msg.text}
                  </div>
              );
          }

          return (
            <div
              key={msg.id}
              className={cn('flex items-end gap-2', isCurrentUser ? 'justify-end' : 'justify-start')}
            >
              {!isCurrentUser && (
                 <div className="w-8 shrink-0">
                    {showAvatar && (
                        <Avatar className="h-8 w-8">
                            <AvatarImage src={msg.userPhotoURL ?? undefined} />
                            <AvatarFallback>{msg.userName.charAt(0)}</AvatarFallback>
                        </Avatar>
                    )}
                </div>
              )}
              <div className={cn('max-w-[75%] rounded-lg p-3 text-sm', isCurrentUser ? 'bg-primary text-primary-foreground' : 'bg-muted')}>
                {!isCurrentUser && showAvatar && <p className="font-semibold text-xs mb-1">{msg.userName}</p>}
                <div 
                  onClick={() => openTextViewer(msg.text, msg.userName)}
                  className="cursor-pointer hover:opacity-80 transition-opacity"
                >
                  <p><RichTextParser text={msg.text} /></p>
                </div>
                 {msg.createdAt && (
                    <p className={cn("text-xs mt-1", isCurrentUser ? "text-primary-foreground/70" : "text-muted-foreground/70")}>
                        {formatDistanceToNow(new Date(msg.createdAt), { addSuffix: true })}
                    </p>
                )}
              </div>
            </div>
          );
        })}
        <div ref={messagesEndRef} />
      </div>

       {isParticipant && (
            <footer className="p-4 border-t">
                <form onSubmit={handleSendMessage} className="flex items-center gap-2">
                <Input
                    id={`plan-chat-input-${plan.id}`}
                    name="plan-chat-message"
                    value={newMessage}
                    onChange={(e) => setNewMessage(e.target.value)}
                    placeholder="Type a message..."
                    autoComplete="off"
                    disabled={isSending}
                    aria-label="Type a message"
                />
                <Button type="submit" size="icon" disabled={!newMessage.trim() || isSending}>
                    <SendHorizonal />
                </Button>
                </form>
            </footer>
        )}
    </div>
  );
}

