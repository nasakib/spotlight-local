'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { MentionBanner } from '@/features/pulse/components/mention-banner';

export function GlobalMentionShortcut() {
  const [isOpen, setIsOpen] = useState(false);
  const router = useRouter();

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      // Check if the target is an input, textarea, or contenteditable
      const target = e.target as HTMLElement;
      const isInput = 
        target.tagName === 'INPUT' || 
        target.tagName === 'TEXTAREA' || 
        target.isContentEditable;

      if (isInput) return;

      if (e.key === '@') {
        e.preventDefault();
        setIsOpen(true);
      }

      if (e.key === 'Escape' && isOpen) {
        setIsOpen(false);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen]);

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-background animate-in fade-in duration-200">
      <div 
        className="fixed inset-0" 
        onClick={() => setIsOpen(false)} 
        aria-hidden="true" 
      />
      <div className="relative z-50">
        <MentionBanner 
          onSelect={(value) => {
            setIsOpen(false);
            if (value === 'AI Assistant') {
              router.push('/ai-concierge');
            } else {
              // Convert the display name or username to a URL-friendly format
              // The MentionBanner currently returns username if available, else name
              router.push(`/users/${value.replace(/\s+/g, '').toLowerCase()}`);
            }
          }} 
          onClose={() => setIsOpen(false)}
        />
      </div>
    </div>
  );
}

