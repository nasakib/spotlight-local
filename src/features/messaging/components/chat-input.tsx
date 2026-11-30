'use client';

import { useState, useRef } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { SendHorizonal, Paperclip, X, Reply, Video, Mic, Loader2 } from 'lucide-react';
import { useToast } from '@/shared/hooks/use-toast';
import { getMediaType } from '@/shared/utils/media-upload';
import { SecureVoiceRecorder } from '@/components/secure-voice-recorder';
import type { ChatMessageData } from '@/services/server/social';

// ============================================================================
// REPLY BANNER
// ============================================================================

function ReplyBanner({ msg, onCancel }: { msg: ChatMessageData; onCancel: () => void }) {
  return (
    <div className="flex items-center gap-2 px-3 py-2 bg-primary/5 border-l-2 border-primary">
      <Reply className="h-3.5 w-3.5 text-primary shrink-0" />
      <div className="flex-1 min-w-0">
        <p className="text-[10px] font-bold text-primary">{msg.authorName}</p>
        <p className="text-xs text-muted-foreground truncate">{msg.content || 'Media'}</p>
      </div>
      <button type="button" onClick={onCancel} className="p-1 rounded-full hover:bg-muted">
        <X className="h-3 w-3 text-muted-foreground" />
      </button>
    </div>
  );
}

interface ChatInputProps {
  replyingTo: ChatMessageData | null;
  setReplyingTo: (msg: ChatMessageData | null) => void;
  threadType: string | null;
  threadAiEnabled: boolean;
  activeActor: { id: string; name: string; type: string; image?: string } | null;
  isBusy: boolean;
  isUploading: boolean;
  onSendMessage: (
    content: string,
    mediaFile: File | null,
    mediaType: 'image' | 'video' | 'audio' | null,
    mediaPreview: string | null,
    replyTo: ChatMessageData | null
  ) => void;
}

export function ChatInput({
  replyingTo,
  setReplyingTo,
  threadType,
  threadAiEnabled,
  activeActor,
  isBusy,
  isUploading,
  onSendMessage,
}: ChatInputProps) {
  const { toast } = useToast();
  const [newMessage, setNewMessage] = useState('');
  const [mediaFile, setMediaFile] = useState<File | null>(null);
  const [mediaPreview, setMediaPreview] = useState<string | null>(null);
  const [mediaType, setMediaType] = useState<'image' | 'video' | 'audio' | null>(null);
  const [isRecording, setIsRecording] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const maxSize = 25 * 1024 * 1024; // 25MB
    if (file.size > maxSize) {
      toast({ title: 'File too large', description: 'Please select a file under 25MB.', variant: 'destructive' });
      return;
    }

    const type = getMediaType(file);
    if (type === 'unknown') {
      toast({ title: 'Unsupported file', description: 'Please select an image, video, or audio file.', variant: 'destructive' });
      return;
    }

    setMediaFile(file);
    setMediaType(type);

    // Generate preview
    if (type === 'image') {
      const reader = new FileReader();
      reader.onloadend = () => setMediaPreview(reader.result as string);
      reader.readAsDataURL(file);
    } else {
      // For video/audio, use object URL
      setMediaPreview(URL.createObjectURL(file));
    }
  };

  const removeMedia = () => {
    if (mediaPreview && mediaType !== 'image') {
      URL.revokeObjectURL(mediaPreview);
    }
    setMediaFile(null);
    setMediaPreview(null);
    setMediaType(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const submitForm = (e: React.FormEvent) => {
    e.preventDefault();
    if ((!newMessage.trim() && !mediaFile) || !activeActor || isBusy) return;
    
    onSendMessage(newMessage, mediaFile, mediaType, mediaPreview, replyingTo);
    
    // Clear state
    setNewMessage('');
    removeMedia();
    setReplyingTo(null);
  };

  const aiSummonHint =
    threadType === 'DM'
      ? 'Tip: mention @spotlight to summon Spotlight AI in this DM.'
      : threadType === 'GROUP' && !threadAiEnabled
        ? 'Tip: mention @spotlight to summon Spotlight AI when group AI is off.'
        : threadType === 'TRIBE'
          ? 'Spotlight AI is live here. Mention @spotlight for direct call-outs.'
          : null;

  return (
    <div className="border-t bg-muted">
      {/* Reply banner */}
      {replyingTo && (
        <ReplyBanner msg={replyingTo} onCancel={() => setReplyingTo(null)} />
      )}

      {/* Media preview */}
      {mediaPreview && mediaType && (
        <div className="p-3 pb-0">
          <div className="relative inline-block">
            {mediaType === 'image' && (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={mediaPreview} alt="Preview" className="h-20 w-20 object-cover rounded-2xl border" />
            )}
            {mediaType === 'video' && (
              <div className="flex items-center gap-2 bg-muted px-3 py-2 rounded-2xl border">
                <Video className="h-4 w-4 text-primary" />
                <span className="text-xs text-muted-foreground truncate max-w-[120px]">{mediaFile?.name}</span>
              </div>
            )}
            {mediaType === 'audio' && (
              <div className="flex items-center gap-2 bg-muted px-3 py-2 rounded-2xl border">
                <Mic className="h-4 w-4 text-primary" />
                <span className="text-xs text-muted-foreground truncate max-w-[120px]">{mediaFile?.name}</span>
              </div>
            )}
            <button
              type="button"
              onClick={removeMedia}
              className="absolute -top-2 -right-2 bg-destructive text-destructive-foreground rounded-full p-1 shadow-md hover:bg-destructive/90"
            >
              <X className="h-3 w-3" />
            </button>
          </div>
        </div>
      )}

      {/* Upload progress */}
      {isUploading && (
        <div className="px-3 py-1 flex items-center gap-2 text-xs text-muted-foreground">
          <Loader2 className="h-3 w-3 animate-spin" />
          Uploading media…
        </div>
      )}

      {aiSummonHint && (
        <div className="px-3 py-1 text-[10px] font-semibold text-primary/80 bg-primary/5 border-t border-primary/10">
          {aiSummonHint}
        </div>
      )}

      {isRecording ? (
        <div className="p-3 bg-muted">
          <SecureVoiceRecorder 
            onStop={(file) => {
              setMediaFile(file);
              setMediaType('audio');
              setMediaPreview(URL.createObjectURL(file));
              setIsRecording(false);
            }}
            onCancel={() => setIsRecording(false)}
          />
        </div>
      ) : (
        <form
          onSubmit={submitForm}
          className="p-3 flex items-center gap-2"
        >
          <input
            type="file"
            accept="image/*,video/*,audio/*"
            className="hidden"
            ref={fileInputRef}
            onChange={handleFileSelect}
            disabled={isBusy}
          />
          <Button
            type="button"
            size="icon"
            variant="ghost"
            className="h-9 w-9 shrink-0 text-muted-foreground rounded-xl"
            onClick={() => fileInputRef.current?.click()}
            disabled={!activeActor || isBusy}
          >
            <Paperclip className="h-4 w-4" />
          </Button>
          <Input
            placeholder={
              replyingTo
                ? `Reply to ${replyingTo.authorName}…`
                : threadType === 'DM'
                  ? 'Type a message… mention @spotlight for AI'
                  : threadType === 'GROUP' && !threadAiEnabled
                    ? 'Type a message… mention @spotlight for AI'
                    : 'Type a message…'
            }
            value={newMessage}
            onChange={(e) => setNewMessage(e.target.value)}
            className="h-9 text-sm focus-visible:ring-primary border-muted-foreground/20 rounded-xl"
            disabled={!activeActor || isBusy}
          />
          {newMessage.trim() || mediaFile ? (
            <Button
              type="submit"
              size="icon"
              className="h-9 w-9 shrink-0 bg-primary hover:bg-primary/90 rounded-xl transition-all shadow-sm"
              disabled={(!newMessage.trim() && !mediaFile) || !activeActor || isBusy}
            >
              {isBusy ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <SendHorizonal className="h-4 w-4" />
              )}
            </Button>
          ) : (
            <Button
              type="button"
              size="icon"
              variant="ghost"
              className="h-9 w-9 shrink-0 text-muted-foreground hover:text-primary hover:bg-primary/10 rounded-xl transition-colors"
              onClick={() => setIsRecording(true)}
              disabled={!activeActor || isBusy}
              title="Record voice message"
            >
              <Mic className="h-5 w-5" />
            </Button>
          )}
        </form>
      )}

      {/* Legal Disclaimer for Spotlight Local (Spotlight Local) AI and App Use */}
      <div className="px-3 pb-2 text-[9px] text-center text-muted-foreground/60 font-medium">
        Disclaimer: Spotlight Local is intended for adults, and children under supervision.
      </div>
    </div>
  );
}

