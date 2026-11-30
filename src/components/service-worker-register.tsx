'use client';

import { useEffect } from 'react';

/**
 * Registers the PWA service worker (`/sw.js`) on mount.
 *
 * Only runs in the browser, only when service workers are supported, and
 * skips registration during development to avoid interfering with Next.js
 * HMR. Failures are logged but never thrown.
 */
export function ServiceWorkerRegister() {
  useEffect(() => {
    if (typeof window === 'undefined') return;
    if (process.env.NODE_ENV !== 'production') return;
    if (!('serviceWorker' in navigator)) return;

    const register = () => {
      navigator.serviceWorker.register('/sw.js').catch((err) => {
        // eslint-disable-next-line no-console
        console.warn('Service worker registration failed:', err);
      });
    };

    if (document.readyState === 'complete') {
      register();
    } else {
      window.addEventListener('load', register, { once: true });
      return () => window.removeEventListener('load', register);
    }
  }, []);

  return null;
}

