import { getMessaging, getToken, isSupported } from 'firebase/messaging';
import { doc, setDoc, serverTimestamp } from 'firebase/firestore';
import { initializeFirebase } from '@/shared/providers/firebase';
import { COLLECTIONS, SUBCOLLECTIONS } from './collections';

const VAPID_KEY = process.env.NEXT_PUBLIC_FCM_VAPID_KEY || ''; // Push is disabled until a real key is configured.

export async function requestPushPermission(): Promise<string | null> {
  if (typeof window === 'undefined') return null;
  // No VAPID key means push is not configured for this deployment; skip the
  // FCM handshake instead of failing on a placeholder key.
  if (!VAPID_KEY) return null;

  try {
    const supported = await isSupported();
    if (!supported) {
      console.log('FCM is not supported in this browser.');
      return null;
    }

    const permission = await Notification.requestPermission();
    if (permission !== 'granted') {
      console.log('Notification permission not granted.');
      return null;
    }

    const { firebaseApp } = initializeFirebase();
    if (!firebaseApp) return null;

    const messaging = getMessaging(firebaseApp);
    const currentToken = await getToken(messaging, { vapidKey: VAPID_KEY });
    
    if (currentToken) {
      return currentToken;
    } else {
      console.log('No registration token available.');
      return null;
    }
  } catch (err) {
    console.error('An error occurred while retrieving token.', err);
    return null;
  }
}

export async function registerFcmToken(userId: string): Promise<void> {
  try {
    const token = await requestPushPermission();
    if (!token) return;

    const { firestore } = initializeFirebase();
    if (!firestore) return;

    // Save token to Firestore
    const tokenRef = doc(firestore, COLLECTIONS.USERS, userId, SUBCOLLECTIONS.FCM_TOKENS, token);
    await setDoc(tokenRef, {
      token,
      platform: 'web',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
      lastSeenAt: serverTimestamp(),
    }, { merge: true });

  } catch (err) {
    console.error('Failed to save FCM token:', err);
  }
}

