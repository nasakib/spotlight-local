'use client';

import { useCallback, useMemo, useState } from 'react';
import { usePathname } from 'next/navigation';

import { GuestActionDialog } from '@/components/guest-action-dialog';
import { useUser } from '@/shared/providers/firebase/provider';

type GuestPrompt = {
  title: string;
  description: string;
  redirectTo: string;
};

const DEFAULT_PROMPT: GuestPrompt = {
  title: 'Create an account to interact',
  description:
    'Guests can explore the pulse, maps, and events. Create a full account to vote, post, save events, and join plans without losing your guest session.',
  redirectTo: '/pulse',
};

export function useGuestActionGuard() {
  const { user } = useUser();
  const pathname = usePathname();
  const [prompt, setPrompt] = useState<GuestPrompt | null>(null);

  const redirectTo = useMemo(() => {
    if (typeof window !== 'undefined' && window.location.search) {
      return `${pathname}${window.location.search}`;
    }

    return pathname || DEFAULT_PROMPT.redirectTo;
  }, [pathname]);

  const requireMember = useCallback((overrides?: Partial<GuestPrompt>) => {
    if (user && !user.isAnonymous) {
      return true;
    }

    setPrompt({
      ...DEFAULT_PROMPT,
      ...overrides,
      redirectTo: overrides?.redirectTo || redirectTo,
    });

    return false;
  }, [redirectTo, user]);

  const dialog = (
    <GuestActionDialog
      open={!!prompt}
      onOpenChange={(open) => {
        if (!open) {
          setPrompt(null);
        }
      }}
      title={prompt?.title}
      description={prompt?.description}
      redirectTo={prompt?.redirectTo}
    />
  );

  return {
    isGuest: !user || user.isAnonymous,
    requireMember,
    guestDialog: dialog,
  };
}
