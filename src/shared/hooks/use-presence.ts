'use client';

import { useEffect, useRef } from 'react';
import { doc, updateDoc, serverTimestamp } from 'firebase/firestore';
import { useUser, useFirebase } from '@/shared/providers/firebase/provider';
import { COLLECTIONS } from '@/lib/collections';

/**
 * Periodically updates the user's `lastSeenAt` timestamp in Firestore
 * to power online/offline presence indicators across the app.
 */
export function usePresence() {
  const { user } = useUser();
  const { firestore } = useFirebase();
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => {
    if (!user || !firestore) return;

    const updatePresence = async () => {
      try {
        await updateDoc(doc(firestore, COLLECTIONS.USERS, user.uid), {
          lastSeenAt: serverTimestamp(),
          isOnline: true,
        });
      } catch {
        // Silently fail if offline or permissions issue
      }
    };

    // Initial update
    void updatePresence();

    // Heartbeat every 60 seconds
    timerRef.current = setInterval(() => {
      void updatePresence();
    }, 60000);

    // On unmount/disconnect attempt to mark offline
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
      // Best effort offline marking (browser beacon or beforeunload usually required for reliability)
      updateDoc(doc(firestore, COLLECTIONS.USERS, user.uid), {
        isOnline: false,
        lastSeenAt: serverTimestamp()
      }).catch(() => {});
    };
  }, [user, firestore]);
}

