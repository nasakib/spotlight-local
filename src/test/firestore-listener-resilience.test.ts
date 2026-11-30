import { describe, expect, it } from 'vitest';
import {
  getListenerRetryDelayMs,
  isPermissionDeniedFirestoreError,
  shouldRetryFirestoreListener,
} from '@/shared/providers/firebase/firestore/listener-resilience';

describe('Firestore listener resilience', () => {
  it('classifies permission-denied and unauthenticated as permission errors', () => {
    expect(isPermissionDeniedFirestoreError({ code: 'permission-denied' } as never)).toBe(true);
    expect(isPermissionDeniedFirestoreError({ code: 'unauthenticated' } as never)).toBe(true);
    expect(isPermissionDeniedFirestoreError({ code: 'unavailable' } as never)).toBe(false);
  });

  it('does not retry non-retriable listener errors', () => {
    expect(shouldRetryFirestoreListener({ code: 'permission-denied' } as never)).toBe(false);
    expect(shouldRetryFirestoreListener({ code: 'invalid-argument' } as never)).toBe(false);
    expect(shouldRetryFirestoreListener({ code: 'failed-precondition' } as never)).toBe(false);
  });

  it('retries transient listener errors', () => {
    expect(shouldRetryFirestoreListener({ code: 'unavailable' } as never)).toBe(true);
    expect(shouldRetryFirestoreListener({ code: 'deadline-exceeded' } as never)).toBe(true);
    expect(shouldRetryFirestoreListener({ code: 'aborted' } as never)).toBe(true);
  });

  it('uses bounded exponential backoff for retry delay', () => {
    expect(getListenerRetryDelayMs(0)).toBe(1000);
    expect(getListenerRetryDelayMs(1)).toBe(2000);
    expect(getListenerRetryDelayMs(2)).toBe(4000);
    expect(getListenerRetryDelayMs(3)).toBe(8000);
    expect(getListenerRetryDelayMs(4)).toBe(16000);
    expect(getListenerRetryDelayMs(5)).toBe(30000);
    expect(getListenerRetryDelayMs(8)).toBe(30000);
  });
});

