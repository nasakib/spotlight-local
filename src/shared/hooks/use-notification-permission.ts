'use client';

import { useEffect, useState, useCallback } from 'react';

type PermissionState = 'default' | 'granted' | 'denied' | 'unsupported';

/**
 * Hook to manage browser notification permissions (PWA compatible).
 * Requests permission on first call, and provides methods to
 * send native notifications when the tab is in background.
 */
export function useNotificationPermission() {
  const [permission, setPermission] = useState<PermissionState>('default');

  useEffect(() => {
    if (typeof window === 'undefined' || !('Notification' in window)) {
      setPermission('unsupported');
      return;
    }
    setPermission(Notification.permission as PermissionState);
  }, []);

  const requestPermission = useCallback(async () => {
    if (typeof window === 'undefined' || !('Notification' in window)) {
      return 'unsupported' as const;
    }

    try {
      const result = await Notification.requestPermission();
      setPermission(result as PermissionState);
      return result as PermissionState;
    } catch {
      return 'denied' as const;
    }
  }, []);

  const sendNotification = useCallback(
    (title: string, options?: NotificationOptions) => {
      if (permission !== 'granted') return;
      if (typeof window === 'undefined' || !('Notification' in window)) return;

      // Only show native notification if page is hidden (background)
      if (document.hidden) {
        try {
          new Notification(title, {
            icon: '/icons/icon-192x192.png',
            badge: '/icons/icon-192x192.png',
            ...options,
          });
        } catch {
          // Silent fail — some browsers restrict Notification constructor
        }
      }
    },
    [permission]
  );

  return { permission, requestPermission, sendNotification };
}

