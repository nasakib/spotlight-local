'use client';

import { useState, useRef, useCallback } from 'react';
import { Plus, Loader2, X, Image as ImageIcon, Video } from 'lucide-react';
import Image from 'next/image';
import { ref, uploadBytes, getDownloadURL } from 'firebase/storage';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Textarea } from '@/components/ui/textarea';
import { useUser, useFirebase } from '@/shared/providers/firebase/provider';
import { useToast } from '@/shared/hooks/use-toast';
import { createStoryAction } from '@/app/pulse/actions/stories-create';

const MAX_FILE_BYTES = 25 * 1024 * 1024; // 25MB — matches storage.rules cap
const ACCEPTED_TYPES = 'image/png,image/jpeg,image/webp,image/gif,video/mp4,video/webm,video/quicktime';

interface AddStoryButtonProps {
  onCreated?: () => void;
}

export function AddStoryButton({ onCreated }: AddStoryButtonProps) {
  const { user } = useUser();
  const { storage } = useFirebase();
  const { toast } = useToast();
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [open, setOpen] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [caption, setCaption] = useState('');
  const [isUploading, setIsUploading] = useState(false);

  const reset = useCallback(() => {
    setFile(null);
    setCaption('');
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setPreviewUrl(null);
  }, [previewUrl]);

  const handleSelectFile = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    const selected = e.target.files?.[0];
    if (!selected) return;
    if (selected.size > MAX_FILE_BYTES) {
      toast({ title: 'File too large', description: 'Stories must be under 25MB.', variant: 'destructive' });
      return;
    }
    setFile(selected);
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setPreviewUrl(URL.createObjectURL(selected));
  }, [previewUrl, toast]);

  const handlePublish = useCallback(async () => {
    if (!user || user.isAnonymous) {
      toast({ title: 'Sign in required', description: 'Sign in to share a story.', variant: 'destructive' });
      return;
    }
    if (!file || !storage) return;

    setIsUploading(true);
    try {
      const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_');
      const path = `stories/${user.uid}/${Date.now()}_${safeName}`;
      const storageRef = ref(storage, path);
      await uploadBytes(storageRef, file, { contentType: file.type });
      const url = await getDownloadURL(storageRef);

      const idToken = await user.getIdToken();
      const result = await createStoryAction({
        idToken,
        authorName: user.displayName || 'You',
        authorImage: user.photoURL || undefined,
        mediaUrl: url,
        mediaType: file.type.startsWith('video') ? 'video' : 'image',
        caption: caption.trim() || undefined,
      });

      if (!result.success) {
        throw new Error(result.error || 'Failed to publish story.');
      }

      toast({ title: 'Story published!', description: 'It will be visible for 24 hours.' });
      reset();
      setOpen(false);
      onCreated?.();
    } catch (error) {
      console.error('publishStory failed', error);
      toast({
        title: 'Could not publish',
        description: error instanceof Error ? error.message : 'Please try again.',
        variant: 'destructive',
      });
    } finally {
      setIsUploading(false);
    }
  }, [user, storage, file, caption, toast, reset, onCreated]);

  if (!user || user.isAnonymous) return null;

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (!next) reset();
      }}
    >
      <DialogTrigger asChild>
        <button
          type="button"
          className="flex h-24 w-24 items-center justify-center overflow-visible bubbly-interaction"
          aria-label="Add a story"
        >
          <div className="flex flex-col items-center">
            <div className="p-[3px] rounded-[50%] rounded-br-none rotate-45 bg-gradient-to-tr from-primary/60 to-primary shadow-sm">
              <div className="w-14 h-14 rounded-[50%] rounded-br-none bg-background border-[3px] border-background flex items-center justify-center overflow-hidden">
                <div className="-rotate-45 flex items-center justify-center w-full h-full">
                  <Plus className="h-7 w-7 text-primary" />
                </div>
              </div>
            </div>
          </div>
        </button>
      </DialogTrigger>
      <DialogContent className="max-w-md rounded-3xl">
        <DialogHeader>
          <DialogTitle>Share a story</DialogTitle>
        </DialogHeader>

        <input
          ref={fileInputRef}
          type="file"
          accept={ACCEPTED_TYPES}
          className="hidden"
          onChange={handleSelectFile}
        />

        {!previewUrl ? (
          <div className="space-y-3">
            <Button
              type="button"
              variant="outline"
              className="w-full h-24 rounded-2xl flex flex-col gap-1"
              onClick={() => fileInputRef.current?.click()}
            >
              <div className="flex items-center gap-3">
                <ImageIcon className="h-5 w-5" />
                <Video className="h-5 w-5" />
              </div>
              <span className="text-sm font-semibold">Choose photo or video</span>
              <span className="text-[11px] text-muted-foreground">Up to 25MB · 24-hour expiry</span>
            </Button>
          </div>
        ) : (
          <div className="space-y-3">
            <div className="relative rounded-2xl overflow-hidden bg-muted aspect-[3/4] max-h-[420px]">
              {file?.type.startsWith('video') ? (
                <video src={previewUrl} className="w-full h-full object-cover" autoPlay muted loop playsInline />
              ) : (
                <Image src={previewUrl} alt="Preview" fill className="object-cover" unoptimized />
              )}
              <button
                type="button"
                onClick={reset}
                className="absolute top-2 right-2 p-1.5 rounded-full bg-black/60 text-white hover:bg-black/80 transition"
                aria-label="Remove media"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <Textarea
              value={caption}
              onChange={(e) => setCaption(e.target.value)}
              maxLength={140}
              placeholder="Add a caption (optional)…"
              className="rounded-2xl resize-none"
              rows={2}
            />
            <Button
              type="button"
              onClick={handlePublish}
              disabled={isUploading}
              className="w-full h-11 rounded-2xl font-bold"
            >
              {isUploading ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Publish Story'}
            </Button>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

