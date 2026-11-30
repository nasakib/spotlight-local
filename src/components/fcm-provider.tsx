'use client';

import { useFCM } from '@/shared/hooks/use-fcm';

export function FCMProvider() {
  useFCM(); // Auto-initializes if permission is granted
  return null;
}

