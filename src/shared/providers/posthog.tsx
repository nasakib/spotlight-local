'use client';

import posthog from 'posthog-js';

if (typeof window !== 'undefined') {
  posthog.init(process.env.NEXT_PUBLIC_POSTHOG_KEY || 'mock-key', {
    api_host: process.env.NEXT_PUBLIC_POSTHOG_HOST || 'https://app.posthog.com',
    // Privacy-first settings
    capture_pageview: false, 
    capture_pageleave: false,
    autocapture: false,
    opt_out_capturing_by_default: false,
    disable_session_recording: true,
    disable_cookie: true,
  });
}

export function PostHogProvider({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}

export function trackEvent(eventName: string, properties: Record<string, unknown> = {}) {
  // Privacy-first location masking
  if (typeof properties.geohash === 'string') {
    // Only keep first 3 chars (~150km box)
    properties.geohash = properties.geohash.substring(0, 3);
  }
  
  if (typeof window !== 'undefined') {
    posthog.capture(eventName, properties);
  }
}

