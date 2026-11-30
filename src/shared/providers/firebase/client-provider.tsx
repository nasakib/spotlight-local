
'use client';

import React, { useMemo, type ReactNode } from 'react';
import { FirebaseProvider } from '@/shared/providers/firebase/provider';
import { initializeFirebase } from '@/shared/providers/firebase';

interface FirebaseClientProviderProps {
  children: ReactNode;
}

/**
 * Initializes Firebase services on the client and wraps its children
 * with the FirebaseProvider. This ensures Firebase is initialized only
 * once and that its context is available to all descendant components.
 */
export function FirebaseClientProvider({ children }: FirebaseClientProviderProps) {
  // useMemo with an empty dependency array ensures Firebase is initialized only once per client session.
  const firebaseServices = useMemo(() => {
    return initializeFirebase();
  }, []);

  return (
    <FirebaseProvider
      firebaseApp={firebaseServices.firebaseApp}
      firestore={firebaseServices.firestore}
      auth={firebaseServices.auth}
      storage={firebaseServices.storage}
    >
      {children}
    </FirebaseProvider>
  );
}

