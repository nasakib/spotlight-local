'use client';

import { useEffect } from 'react';

/**
 * Global error boundary — catches errors thrown by the ROOT LAYOUT itself.
 * This replaces the entire <html> tree, so it MUST define its own <html>/<body>.
 *
 * In Next.js App Router:
 * - error.tsx   → catches errors within {children} of the layout
 * - global-error.tsx → catches errors IN the layout / providers themselves
 *
 * Without this file, any error thrown by a provider (Firebase, Auth, Weather, etc.)
 * would crash the app with the browser's default white-screen error page and
 * no way for the user to recover.
 */
export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error('[GlobalError] Root layout crash:', error);
  }, [error]);

  return (
    <html lang="en">
      <body
        style={{
          margin: 0,
          minHeight: '100vh',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          fontFamily:
            'Nunito, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
          backgroundColor: '#0a0a0a',
          color: '#fafafa',
        }}
      >
        <div
          style={{
            maxWidth: 480,
            width: '100%',
            padding: 32,
            textAlign: 'center',
          }}
        >
          <div
            style={{
              fontSize: 48,
              marginBottom: 16,
            }}
          >
            ⚠️
          </div>
          <h1
            style={{
              fontSize: 24,
              fontWeight: 900,
              letterSpacing: '-0.025em',
              marginBottom: 8,
            }}
          >
            Something went wrong
          </h1>
          <p
            style={{
              fontSize: 15,
              color: '#a1a1aa',
              marginBottom: 24,
              lineHeight: 1.6,
            }}
          >
            The app encountered a critical error during startup. This usually
            resolves itself — please try refreshing.
          </p>
          <div style={{ display: 'flex', gap: 12, justifyContent: 'center' }}>
            <button
              onClick={() => reset()}
              style={{
                padding: '10px 24px',
                fontSize: 14,
                fontWeight: 700,
                borderRadius: 12,
                border: 'none',
                backgroundColor: '#a855f7',
                color: 'white',
                cursor: 'pointer',
              }}
            >
              Try Again
            </button>
            <button
              onClick={() => (window.location.href = '/')}
              style={{
                padding: '10px 24px',
                fontSize: 14,
                fontWeight: 700,
                borderRadius: 12,
                border: '1px solid #27272a',
                backgroundColor: 'transparent',
                color: '#fafafa',
                cursor: 'pointer',
              }}
            >
              Go Home
            </button>
          </div>
          {error.digest && (
            <p
              style={{
                marginTop: 24,
                fontSize: 11,
                color: '#52525b',
                fontFamily: 'monospace',
              }}
            >
              Error reference: {error.digest}
            </p>
          )}
        </div>
      </body>
    </html>
  );
}

