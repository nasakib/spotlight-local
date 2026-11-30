'use client';

import React, { useState, useEffect } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { decryptBlob } from '@/shared/utils/crypto';
import { AudioVisualizer } from '@/components/audio-visualizer';
import { Lock, Unlock, AlertCircle, Loader2 } from 'lucide-react';
import { cn } from '@/shared/utils';

interface SecureAudioPlayerProps {
  url: string; // The URL to the audio file (encrypted or not)
  isEncrypted?: boolean; // Whether the audio is encrypted
  className?: string;
  originalMimeType?: string;
  variant?: 'default' | 'compact';
}

export function SecureAudioPlayer({ url, isEncrypted = false, className, originalMimeType = 'audio/webm', variant = 'default' }: SecureAudioPlayerProps) {
  const [password, setPassword] = useState('');
  const [isDecrypting, setIsDecrypting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [decryptedUrl, setDecryptedUrl] = useState<string | null>(null);

  useEffect(() => {
    // Cleanup the object URL when component unmounts or URL changes
    return () => {
      if (decryptedUrl) {
        URL.revokeObjectURL(decryptedUrl);
      }
    };
  }, [decryptedUrl]);

  const handleDecrypt = async () => {
    if (!password) {
      setError('Password is required');
      return;
    }

    setIsDecrypting(true);
    setError(null);

    try {
      // 1. Fetch the encrypted blob from the URL
      const response = await fetch(url);
      if (!response.ok) throw new Error('Failed to fetch encrypted audio file');
      const encryptedBlob = await response.blob();

      // 2. Decrypt it using the provided password
      const decryptedBlob = await decryptBlob(encryptedBlob, password, originalMimeType);

      // 3. Create a temporary local URL for playback
      const blobUrl = URL.createObjectURL(decryptedBlob);
      setDecryptedUrl(blobUrl);
    } catch (err) {
      console.error('Decryption error:', err);
      setError('Decryption failed. Incorrect password or corrupted file.');
    } finally {
      setIsDecrypting(false);
    }
  };

  if (decryptedUrl) {
    return (
      <div className={cn("flex flex-col gap-2", className)}>
        <div className="flex items-center gap-2 px-2 text-xs font-semibold text-emerald-500">
          <Unlock className="w-3 h-3" />
          <span>Decrypted Audio</span>
        </div>
        <AudioVisualizer url={decryptedUrl} variant={variant} />
      </div>
    );
  }

  if (!isEncrypted) {
    return <AudioVisualizer url={url} variant={variant} className={className} />;
  }

  return (
    <div className={cn("flex flex-col gap-3 p-4 bg-card border rounded-3xl shadow-sm", className)}>
      <div className="flex items-center gap-2 mb-1 px-1">
        <Lock className="w-4 h-4 text-primary" />
        <span className="text-sm font-semibold text-foreground">Encrypted Voice Note</span>
      </div>

      <div className="flex items-center gap-2">
        <Input 
          type="password"
          placeholder="Enter password to unlock..."
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          className="rounded-xl bg-background/50 h-9"
          onKeyDown={(e) => e.key === 'Enter' && handleDecrypt()}
        />
        <Button 
          onClick={handleDecrypt} 
          disabled={!password || isDecrypting}
          size="sm"
          className="rounded-xl font-bold shrink-0 h-9"
        >
          {isDecrypting ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Unlock'}
        </Button>
      </div>

      {error && (
        <div className="flex items-center gap-1.5 px-1 mt-1 text-destructive text-xs font-medium">
          <AlertCircle className="w-3 h-3" />
          <span>{error}</span>
        </div>
      )}
    </div>
  );
}

