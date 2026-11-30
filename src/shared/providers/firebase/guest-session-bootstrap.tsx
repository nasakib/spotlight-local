'use client';

import { useEffect, useRef } from 'react';
import { usePathname } from 'next/navigation';
import { onAuthStateChanged, signInAnonymously, type Auth } from 'firebase/auth';
import { isGuestEligiblePath } from '@/shared/utils/guest-session';

export function GuestSessionBootstrap({ auth }: { auth: Auth | null }) {
  const pathname = usePathname();
  const isBootstrappingRef = useRef(false);

  useEffect(() => {
    if (!auth || !isGuestEligiblePath(pathname)) {
      return;
    }

    const unsubscribe = onAuthStateChanged(auth, async (firebaseUser) => {
      if (firebaseUser) {
        isBootstrappingRef.current = false;
        return;
      }

      if (isBootstrappingRef.current) {
        return;
      }

      isBootstrappingRef.current = true;

      try {
        await signInAnonymously(auth);
      } catch (error) {
        isBootstrappingRef.current = false;
        console.error('[GuestSessionBootstrap] Failed to establish guest session:', error);
      }
    });

    return () => unsubscribe();
  }, [auth, pathname]);

  return null;
}
