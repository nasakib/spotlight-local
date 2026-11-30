
'use client';

import { firebaseConfig, isFirebaseConfigured } from '@/shared/providers/firebase/config';
import { initializeApp, getApps, FirebaseApp } from 'firebase/app';
import { Auth, getAuth, connectAuthEmulator } from 'firebase/auth';
import { getFirestore, initializeFirestore, Firestore, connectFirestoreEmulator } from 'firebase/firestore';
import { getStorage, FirebaseStorage, connectStorageEmulator } from 'firebase/storage';

const FIREBASE_APP_NAME = 'default';

function initializeClientFirestore(app: FirebaseApp): Firestore {
  const shouldForceLongPolling = process.env.NEXT_PUBLIC_FIRESTORE_FORCE_LONG_POLLING === 'true';
  const shouldAutoDetectLongPolling =
    process.env.NEXT_PUBLIC_FIRESTORE_AUTO_DETECT_LONG_POLLING === 'true' ||
    process.env.NEXT_PUBLIC_USE_FIREBASE_EMULATORS === 'true';

  if (!shouldForceLongPolling && !shouldAutoDetectLongPolling) {
    return getFirestore(app);
  }

  try {
    return initializeFirestore(app, {
      experimentalForceLongPolling: shouldForceLongPolling,
      experimentalAutoDetectLongPolling: shouldAutoDetectLongPolling,
    });
  } catch {
    // initializeFirestore throws when an instance already exists for this app.
    return getFirestore(app);
  }
}

// IMPORTANT: DO NOT MODIFY THIS FUNCTION
export function initializeFirebase(): {
    firebaseApp: FirebaseApp | null;
    auth: Auth | null;
    firestore: Firestore | null;
    storage: FirebaseStorage | null;
    isConfigured: boolean;
} {
  if (!isFirebaseConfigured) {
    // This will be caught by the provider and a helpful error will be shown.
    return { firebaseApp: null, auth: null, firestore: null, storage: null, isConfigured: false };
  }

  const app = getApps().find(app => app.name === FIREBASE_APP_NAME) || initializeApp(firebaseConfig, FIREBASE_APP_NAME);
  const auth = getAuth(app);
  const storage = getStorage(app);
  const firestore = initializeClientFirestore(app);

  // Connect to the emulators whenever the emulator flag is set, regardless of NODE_ENV.
  // This keeps client-side emulator behaviour consistent with the server-side initialisation
  // in firebase-server.ts, which also only checks NEXT_PUBLIC_USE_FIREBASE_EMULATORS.
  if (process.env.NEXT_PUBLIC_USE_FIREBASE_EMULATORS === 'true') {
    console.log('Connecting to Firebase Emulators...');
    connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
    connectFirestoreEmulator(firestore, '127.0.0.1', 8080);
    connectStorageEmulator(storage, '127.0.0.1', 9199);
  }

  return {
    firebaseApp: app,
    auth,
    firestore,
    storage,
    isConfigured: true,
  };
}

export * from './provider';
export * from './client-provider';
export * from './firestore/use-collection';
export * from './firestore/use-doc';
export * from './errors';
export * from './error-emitter';

