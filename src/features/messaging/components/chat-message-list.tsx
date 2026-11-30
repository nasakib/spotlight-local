'use client';

import { useState, useRef, useEffect } from 'react';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Building, Reply, Loader2 } from 'lucide-react';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';
import { formatDistanceToNow } from 'date-fns';
import { cn } from '@/shared/utils';
import type { ChatMessageData } from '@/services/server/social';
import { RichTextParser } from '@/components/rich-text-parser';
import { MediaViewer } from '@/components/media-viewer';
import { SecureAudioPlayer } from '@/components/secure-audio-player';
import { getExpandedMediaUrl, getPreviewMediaUrl, getResponsiveMediaSrcSet } from '@/shared/utils/media-upload';
import { AiLoadingBubble } from './ai-loading-bubble';

// ============================================================================
// MEDIA RENDERER
// ============================================================================

function MediaRenderer({
  url,
  type,
  className,
  onOpen,
  srcSet,
  sizes,
  fallbackUrl,
}: {
  url: string;
  type?: string;
  className?: string;
  onOpen?: () => void;
  srcSet?: string;
  sizes?: string;
  fallbackUrl?: string;
}) {
  if (type === 'video') {
    return (
      <button type="button" onClick={onOpen} className="block text-left w-full">
        <video
          src={url}
          muted
          playsInline
          preload="metadata"
          className={cn('rounded-lg max-w-full max-h-60', className)}
        />
        <span className="mt-1 inline-block text-[11px] font-semibold text-muted-foreground">Tap to open video</span>
      </button>
    );
  }
  if (type === 'audio') {
    return (
      <div className={cn('w-full max-w-[240px]', className)}>
        <SecureAudioPlayer url={url} variant="compact" />
      </div>
    );
  }
  // Default: image
  return (
    <button type="button" onClick={onOpen} className="block text-left">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={url}
        srcSet={srcSet}
        sizes={sizes}
        alt="Attached media"
        className={cn('rounded-lg max-w-full h-auto max-h-60 object-cover', className)}
        loading="lazy"
        decoding="async"
        onError={(event) => {
          const img = event.currentTarget;
          if (fallbackUrl && img.src !== fallbackUrl) {
            img.srcset = '';
            img.src = fallbackUrl;
          }
        }}
      />
    </button>
  );
}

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
        <div className="flex-1 overflow-y-auto mt-4 p-4 rounded-3xl border bg-muted">
          <p className="whitespace-pre-wrap break-words break-all text-sm leading-relaxed text-foreground">{content}</p>
        </div>
      </DialogContent>
    </Dialog>
  );
}

interface ChatMessageListProps {
  messages: ChatMessageData[];
  isLoading: boolean;
  activeActor: { id: string; name: string; type: string; image?: string } | null;
  setReplyingTo: (msg: ChatMessageData) => void;
}

export function ChatMessageList({
  messages,
  isLoading,
  activeActor,
  setReplyingTo,
}: ChatMessageListProps) {
  const [viewerOpen, setViewerOpen] = useState(false);
  const [viewerMedia, setViewerMedia] = useState<{ url: string; type: 'image' | 'video' | 'audio'; fallbackUrls?: string[] } | null>(null);
  const [textViewerOpen, setTextViewerOpen] = useState(false);
  const [textViewerContent, setTextViewerContent] = useState<{ text: string; authorName: string } | null>(null);

  const messagesEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const openMediaViewer = (url: string, type?: string, fallbackUrls?: string[]) => {
    const safeType: 'image' | 'video' | 'audio' =
      type === 'video' || type === 'audio' ? type : 'image';
    setViewerMedia({ url, type: safeType, fallbackUrls });
    setViewerOpen(true);
  };

  const openTextViewer = (text: string, authorName: string) => {
    setTextViewerContent({ text, authorName });
    setTextViewerOpen(true);
  };

  return (
    <>
      <MediaViewer
        open={viewerOpen}
        onOpenChange={setViewerOpen}
        media={viewerMedia}
      />
      <ContentViewer
        open={textViewerOpen}
        onOpenChange={setTextViewerOpen}
        content={textViewerContent?.text || null}
        title={textViewerContent ? `Message from ${textViewerContent.authorName}` : undefined}
      />

      <div className="flex-1 overflow-y-auto p-4 space-y-3">
        {isLoading ? (
          <div className="flex justify-center items-center h-full">
            <Loader2 className="h-6 w-6 animate-spin text-primary" />
          </div>
        ) : messages.length === 0 ? (
          <div className="flex justify-center items-center h-full text-muted-foreground text-sm">
            No messages yet. Start the conversation!
          </div>
        ) : (
          messages.map((msg) => {
            const isMine = msg.authorId === activeActor?.id;
            const isAi = msg.authorId === 'ai_concierge' || msg.authorId === 'system';
            const isAiPending = isAi && msg.aiState === 'pending';
            return (
              <div
                key={msg.id}
                className={cn(
                  'flex items-end gap-2 group',
                  isMine ? 'justify-end' : 'justify-start'
                )}
              >
                {!isMine && (
                  <Avatar className="h-6 w-6 shrink-0">
                    <AvatarImage src={msg.authorImage} />
                    <AvatarFallback>{msg.authorName.charAt(0)}</AvatarFallback>
                  </Avatar>
                )}
                <div
                  className={cn(
                    'max-w-[80%] rounded-3xl px-3 py-1.5 text-sm shadow-sm relative',
                    isAi
                      ? 'rounded-bl-none'
                      : isMine
                        ? 'rounded-br-none'
                        : 'bg-muted rounded-bl-none'
                  )}
                  style={
                    isAi
                      ? { background: '#0a0a0f', color: '#a78bfa' }
                      : isMine
                        ? { background: '#ffffff', color: '#7c3aed', boxShadow: '0 1px 3px rgba(124,58,237,0.12)' }
                        : undefined
                  }
                >
                  {/* Author name (other users only) */}
                  {!isMine && (
                    <div className="flex items-center gap-1 mb-0.5 overflow-hidden">
                      <p
                        className="text-[10px] font-bold truncate break-all"
                        style={isAi ? { color: '#c4b5fd' } : undefined}
                      >{msg.authorName}</p>
                      {msg.authorType === 'BUSINESS' && (
                        <Building className="h-2 w-2 shrink-0" style={isAi ? { color: '#7c3aed' } : undefined} />
                      )}
                    </div>
                  )}

                  {/* Reply reference */}
                  {msg.replyToId && (
                    <div className={cn(
                      'text-[10px] px-2 py-1 rounded-2xl mb-1 border-l-2 overflow-hidden',
                      isAi
                        ? 'border-purple-400/40'
                        : isMine
                          ? 'border-purple-400/40'
                          : 'bg-background border-primary/30'
                    )}
                    style={
                      isAi
                        ? { background: 'rgba(124,58,237,0.1)' }
                        : isMine
                          ? { background: 'rgba(124,58,237,0.06)' }
                          : undefined
                    }
                    >
                      <p className="font-bold opacity-80 truncate break-all">{msg.replyToAuthor}</p>
                      <p className="opacity-60 truncate break-all">{msg.replyToContent || 'Media'}</p>
                    </div>
                  )}

                  {/* Media */}
                  {!isAiPending && msg.mediaUrls && msg.mediaUrls.length > 0 && (
                    <div className="mb-1.5">
                      <MediaRenderer
                        url={msg.mediaType === 'image' ? getPreviewMediaUrl(msg.mediaUrls[0]) : msg.mediaUrls[0]}
                        type={msg.mediaType}
                        srcSet={msg.mediaType === 'image' ? getResponsiveMediaSrcSet(msg.mediaUrls[0]) : undefined}
                        sizes={msg.mediaType === 'image' ? '(max-width: 640px) 200px, 320px' : undefined}
                        fallbackUrl={msg.mediaType === 'image' ? msg.mediaUrls[0] : undefined}
                        onOpen={() => openMediaViewer(msg.mediaType === 'image' ? getExpandedMediaUrl(msg.mediaUrls?.[0] || '') : (msg.mediaUrls?.[0] || ''), msg.mediaType, msg.mediaType === 'image' && msg.mediaUrls?.[0] ? [getPreviewMediaUrl(msg.mediaUrls[0]), msg.mediaUrls[0]] : undefined)}
                      />
                    </div>
                  )}

                  {/* Text content */}
                  {isAiPending ? (
                    <AiLoadingBubble />
                  ) : msg.content ? (
                    <div 
                      onClick={() => openTextViewer(msg.content!, msg.authorName)} 
                      className="cursor-pointer hover:opacity-80 transition-opacity overflow-hidden"
                    >
                      <p className="leading-relaxed break-words whitespace-pre-wrap break-all">
                        <RichTextParser text={msg.content} />
                      </p>
                    </div>
                  ) : null}

                  {/* Timestamp */}
                  <p
                    className="text-[8px] mt-1 text-right opacity-70"
                    style={
                      isAi
                        ? { color: '#7c3aed' }
                        : isMine
                          ? { color: '#9333ea' }
                          : undefined
                    }
                  >
                    {formatDistanceToNow(new Date(msg.createdAt), {
                      addSuffix: true,
                    })}
                  </p>

                  {/* Reply button (appears on hover) */}
                  <button
                    type="button"
                    onClick={() => setReplyingTo(msg)}
                    className={cn(
                      'absolute -top-2 opacity-0 group-hover:opacity-100 transition-opacity',
                      'bg-background border shadow-sm rounded-full p-1 hover:bg-muted',
                      isMine ? '-left-2' : '-right-2'
                    )}
                    disabled={isAiPending}
                  >
                    <Reply className="h-3 w-3 text-muted-foreground" />
                  </button>
                </div>
              </div>
            );
          })
        )}
        <div ref={messagesEndRef} />
      </div>
    </>
  );
}

