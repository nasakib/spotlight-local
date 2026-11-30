
'use client';

import React, {
  createContext,
  useContext,
  ReactNode,
  useMemo,
  useState,
  useEffect,
} from 'react';
import { FirebaseApp } from 'firebase/app';
import { Firestore } from 'firebase/firestore';
import { Auth, User, onAuthStateChanged } from 'firebase/auth';
import { FirebaseStorage } from 'firebase/storage';
import { FirebaseErrorListener } from '@/components/FirebaseErrorListener';
import { GuestSessionBootstrap } from './guest-session-bootstrap';
import { usePresence } from '@/shared/hooks/use-presence';

function PresenceHeartbeat() {
  usePresence();
  return null;
}

interface FirebaseProviderProps {
  children: ReactNode;
  firebaseApp: FirebaseApp | null;
  firestore: Firestore | null;
  auth: Auth | null;
  storage: FirebaseStorage | null;
}

// Context for Firebase services
export interface FirebaseServiceContextState {
  isConfigured: boolean;
  firebaseApp: FirebaseApp | null;
  firestore: Firestore | null;
  storage: FirebaseStorage | null;
  auth: Auth | null;
  db: Firestore | null;
}

// Context for user authentication state
export interface UserAuthState {
  user: User | null;
  loading: boolean;
  error: Error | null;
}

// Create two separate contexts
export const FirebaseServiceContext = createContext<FirebaseServiceContextState | undefined>(undefined);
export const UserAuthContext = createContext<UserAuthState | undefined>(undefined);

/**
 * Provides Firebase services to its children.
 */
export const FirebaseProvider: React.FC<FirebaseProviderProps> = ({
  children,
  firebaseApp,
  firestore,
  auth,
  storage,
}) => {
  const isConfigured = !!firebaseApp;

  const serviceContextValue = useMemo((): FirebaseServiceContextState => ({
    isConfigured,
    firebaseApp,
    firestore,
    auth,
    storage,
    db: firestore,
  }), [isConfigured, firebaseApp, firestore, auth, storage]);

  if (!isConfigured) {
    return (
      <div>
        <h1>Firebase is not configured</h1>
        <p>Please check your .env file and Firebase project setup.</p>
      </div>
    );
  }

  // User state is handled in a separate provider/hook now.
  return (
    <FirebaseServiceContext.Provider value={serviceContextValue}>
      <FirebaseErrorListener />
      <GuestSessionBootstrap auth={auth} />
      <PresenceHeartbeat />
      {children}
    </FirebaseServiceContext.Provider>
  );
};


// Hook to access Firebase services
export const useFirebase = (): FirebaseServiceContextState => {
  const context = useContext(FirebaseServiceContext);
  if (context === undefined) {
    throw new Error('useFirebase must be used within a FirebaseProvider.');
  }
  return context;
};

// Hook to access user authentication state
export const useUser = (): UserAuthState => {
  const { auth } = useFirebase();
  const [userAuthState, setUserAuthState] = useState<UserAuthState>({
    user: null,
    loading: true,
    error: null,
  });

  useEffect(() => {
    if (!auth) {
      setUserAuthState({ user: null, loading: false, error: null });
      return;
    }

    const unsubscribe = onAuthStateChanged(
      auth,
      (firebaseUser) => {
        setUserAuthState({ user: firebaseUser, loading: false, error: null });
        if (firebaseUser && !firebaseUser.isAnonymous) {
          import('@/lib/fcm').then(({ registerFcmToken }) => {
            registerFcmToken(firebaseUser.uid);
          }).catch(err => console.error('FCM init failed', err));
        }
      },
      (error) => {
        setUserAuthState({ user: null, loading: false, error });
      }
    );

    return () => unsubscribe();
  }, [auth]);

  return userAuthState;
};


export const useAuth = (): Auth | null => {
  const { auth } = useFirebase();
  return auth;
};

export const useFirestore = (): Firestore | null => {
  const { firestore } = useFirebase();
  return firestore;
};

export const useFirebaseApp = (): FirebaseApp | null => {
  const { firebaseApp } = useFirebase();
  return firebaseApp;
};

