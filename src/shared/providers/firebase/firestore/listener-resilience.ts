'use client';

import type { FirestoreError } from 'firebase/firestore';

const NON_RETRIABLE_CODES = new Set([
  'permission-denied',
  'unauthenticated',
  'invalid-argument',
  'not-found',
  'failed-precondition',
]);

const TRANSIENT_CODES = new Set([
  'aborted',
  'cancelled',
  'deadline-exceeded',
  'internal',
  'resource-exhausted',
  'unavailable',
  'unknown',
]);

const RETRY_BASE_DELAY_MS = 1000;
const RETRY_MAX_DELAY_MS = 30000;
const RETRY_EXPONENT_CAP = 5;

export function isPermissionDeniedFirestoreError(
  error: Pick<FirestoreError, 'code'> | null | undefined
): boolean {
  return error?.code === 'permission-denied' || error?.code === 'unauthenticated';
}

export function shouldRetryFirestoreListener(
  error: Pick<FirestoreError, 'code'> | null | undefined
): boolean {
  if (!error?.code) return true;
  if (NON_RETRIABLE_CODES.has(error.code)) return false;
  if (TRANSIENT_CODES.has(error.code)) return true;

  // Unknown codes are retried optimistically because listener transport failures can be environment-specific.
  return true;
}

export function getListenerRetryDelayMs(attempt: number): number {
  const safeAttempt = Math.max(0, Math.floor(attempt));
  const exponent = Math.min(RETRY_EXPONENT_CAP, safeAttempt);
  return Math.min(RETRY_MAX_DELAY_MS, RETRY_BASE_DELAY_MS * (2 ** exponent));
}

