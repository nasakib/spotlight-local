'use client';

import { useEffect, useState } from 'react';
import { getMessaging, getToken, onMessage, isSupported } from 'firebase/messaging';
import { useFirebase, useUser } from '@/shared/providers/firebase/provider';
import { updateUserFcmTokenAction } from '@/app/profile/actions';

export function useFCM() {
  const { firebaseApp } = useFirebase();
  const { user } = useUser();
  const [fcmToken, setFcmToken] = useState<string | null>(null);
  const [permission, setPermission] = useState<NotificationPermission>('default');

  useEffect(() => {
    if (typeof window !== 'undefined' && 'Notification' in window) {
      setPermission(Notification.permission);
    }
  }, []);

  useEffect(() => {
    let unsubscribe: (() => void) | undefined;

    const setupFCM = async () => {
      if (!firebaseApp || !user) return;
      
      const supported = await isSupported();
      if (!supported) {
        console.warn('FCM is not supported in this browser.');
        return;
      }

      if (Notification.permission === 'granted') {
        try {
          const messaging = getMessaging(firebaseApp);
          
          // Construct SW URL with config params
          const config = firebaseApp.options;
          const params = new URLSearchParams();
          if (config.apiKey) params.append('apiKey', config.apiKey);
          if (config.authDomain) params.append('authDomain', config.authDomain);
          if (config.projectId) params.append('projectId', config.projectId);
          if (config.storageBucket) params.append('storageBucket', config.storageBucket);
          if (config.messagingSenderId) params.append('messagingSenderId', config.messagingSenderId);
          if (config.appId) params.append('appId', config.appId);

          const swUrl = `/firebase-messaging-sw.js?${params.toString()}`;
          const registration = await navigator.serviceWorker.register(swUrl);

          const vapidKey = process.env.NEXT_PUBLIC_VAPID_KEY;
          if (!vapidKey) {
            console.warn('[useFCM] NEXT_PUBLIC_VAPID_KEY is missing. Push notifications will not work.');
            return;
          }

          const token = await getToken(messaging, {
            vapidKey,
            serviceWorkerRegistration: registration,
          });

          if (token) {
            setFcmToken(token);
            // Save token to user profile
            const idToken = await user.getIdToken();
            await updateUserFcmTokenAction(idToken, user.uid, token);
          }

          unsubscribe = onMessage(messaging, (payload) => {
            console.log('[useFCM] Foreground message received: ', payload);
            // Foreground notifications can be handled here (e.g., toast)
          });

        } catch (err) {
          console.error('[useFCM] An error occurred while retrieving token. ', err);
        }
      }
    };

    setupFCM();

    return () => {
      if (unsubscribe) unsubscribe();
    };
  }, [firebaseApp, user, permission]);

  const requestPermission = async () => {
    if (typeof window !== 'undefined' && 'Notification' in window) {
      const p = await Notification.requestPermission();
      setPermission(p);
      return p;
    }
    return 'denied';
  };

  return { fcmToken, permission, requestPermission };
}

