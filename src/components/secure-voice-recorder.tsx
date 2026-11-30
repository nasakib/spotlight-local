'use client';

import React, { useState } from 'react';
import { VoiceRecorder } from '@/components/voice-recorder';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { encryptBlob } from '@/shared/utils/crypto';
import { Lock } from 'lucide-react';
import { cn } from '@/shared/utils';
import { toast } from '@/shared/hooks/use-toast';

interface SecureVoiceRecorderProps {
  onStop: (file: File) => void;
  onCancel: () => void;
  className?: string;
}

export function SecureVoiceRecorder({ onStop, onCancel, className }: SecureVoiceRecorderProps) {
  const [password, setPassword] = useState('');
  const [isEncrypting, setIsEncrypting] = useState(false);

  const handleStop = async (file: File) => {
    if (!password) {
      toast({
        title: 'Encryption Required',
        description: 'Please set a password to encrypt this audio before sending.',
        variant: 'destructive',
      });
      return;
    }

    setIsEncrypting(true);
    try {
      // The file returned by VoiceRecorder is a Blob
      const encryptedBlob = await encryptBlob(file, password);
      
      // Create a new file with .enc extension to denote it's encrypted
      const encryptedFile = new File(
        [encryptedBlob], 
        file.name.replace(/\.(webm|mp4)$/, '.enc'), 
        { type: 'application/octet-stream' }
      );
      
      toast({
        title: 'Audio Encrypted',
        description: 'Your voice note has been securely encrypted.',
      });
      
      onStop(encryptedFile);
    } catch (err) {
      console.error('Encryption failed:', err);
      toast({
        title: 'Encryption Failed',
        description: 'An error occurred while encrypting the audio.',
        variant: 'destructive',
      });
    } finally {
      setIsEncrypting(false);
    }
  };

  return (
    <div className={cn("flex flex-col gap-3 p-4 bg-card border rounded-3xl shadow-sm", className)}>
      <div className="flex items-center gap-2 mb-2 px-1">
        <Lock className="w-4 h-4 text-primary" />
        <span className="text-sm font-semibold text-primary">Secure Voice Note</span>
      </div>
      
      <div className="space-y-1.5 px-1">
        <Label htmlFor="encryption-password" className="text-xs text-muted-foreground">Encryption Password (Required)</Label>
        <Input 
          id="encryption-password"
          type="password"
          placeholder="Enter a strong password..."
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          className="rounded-xl bg-background/50"
        />
      </div>

      <div className={cn("transition-opacity", isEncrypting && "opacity-50 pointer-events-none")}>
        <VoiceRecorder 
          onStop={handleStop} 
          onCancel={onCancel}
          className="border-0 shadow-none p-0 bg-transparent"
        />
      </div>
    </div>
  );
}

