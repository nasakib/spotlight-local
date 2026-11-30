'use client';
    
import { useState, useEffect, useRef } from 'react';
import {
  DocumentReference,
  onSnapshot,
  DocumentData,
  FirestoreError,
  DocumentSnapshot,
} from 'firebase/firestore';
import { errorEmitter } from '@/shared/providers/firebase/error-emitter';
import { FirestorePermissionError } from '@/shared/providers/firebase/errors';
import {
  getListenerRetryDelayMs,
  isPermissionDeniedFirestoreError,
  shouldRetryFirestoreListener,
} from './listener-resilience';

/** Utility type to add an 'id' field to a given type T. */
type WithId<T> = T & { id: string };

/**
 * Interface for the return value of the useDoc hook.
 * @template T Type of the document data.
 */
export interface UseDocResult<T> {
  data: WithId<T> | null; // Document data with ID, or null.
  isLoading: boolean;       // True if loading.
  error: FirestoreError | Error | null; // Error object, or null.
}

/**
 * React hook to subscribe to a single Firestore document in real-time.
 * Handles nullable references.
 * 
 * IMPORTANT! YOU MUST MEMOIZE the inputted memoizedTargetRefOrQuery or BAD THINGS WILL HAPPEN
 * use useMemo to memoize it per React guidence.  Also make sure that it's dependencies are stable
 * references
 *
 *
 * @template T Optional type for document data. Defaults to any.
 * @param {DocumentReference<DocumentData> | null | undefined} docRef -
 * The Firestore DocumentReference. Waits if null/undefined.
 * @returns {UseDocResult<T>} Object with data, isLoading, error.
 */
export function useDoc<T = unknown>(
  memoizedDocRef: DocumentReference<DocumentData> | null | undefined,
  options?: { suppressGlobalError?: boolean }
): UseDocResult<T> {
  type StateDataType = WithId<T> | null;

  const [data, setData] = useState<StateDataType>(null);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [error, setError] = useState<FirestoreError | Error | null>(null);
  const [retryAttempt, setRetryAttempt] = useState<number>(0);
  const retryTimeoutRef = useRef<number | null>(null);

  useEffect(() => {
    if (!memoizedDocRef) {
      if (retryTimeoutRef.current !== null) {
        clearTimeout(retryTimeoutRef.current);
        retryTimeoutRef.current = null;
      }
      setData(null);
      setIsLoading(false);
      setError(null);
      setRetryAttempt(0);
      return;
    }

    let isActive = true;

    if (retryTimeoutRef.current !== null) {
      clearTimeout(retryTimeoutRef.current);
      retryTimeoutRef.current = null;
    }

    setIsLoading(retryAttempt === 0);
    setError(null);

    const unsubscribe = onSnapshot(
      memoizedDocRef,
      (snapshot: DocumentSnapshot<DocumentData>) => {
        if (!isActive) return;

        if (snapshot.exists()) {
          setData({ ...(snapshot.data() as T), id: snapshot.id });
        } else {
          // Document does not exist
          setData(null);
        }
        setRetryAttempt((current) => (current === 0 ? current : 0));
        setError(null);
        setIsLoading(false);
      },
      (listenerError: FirestoreError) => {
        if (!isActive) return;

        if (isPermissionDeniedFirestoreError(listenerError)) {
          const contextualError = new FirestorePermissionError({
            operation: 'get',
            path: memoizedDocRef.path,
          });

          setError(contextualError);
          setData(null);
          setIsLoading(false);
          setRetryAttempt(0);

          if (!options?.suppressGlobalError) {
            errorEmitter.emit('permission-error', contextualError);
          }
          return;
        }

        setError(listenerError);
        setIsLoading(false);

        if (shouldRetryFirestoreListener(listenerError)) {
          const retryDelayMs = getListenerRetryDelayMs(retryAttempt);
          retryTimeoutRef.current = window.setTimeout(() => {
            if (!isActive) return;
            setRetryAttempt((current) => current + 1);
          }, retryDelayMs);
        }
      }
    );

    return () => {
      isActive = false;
      unsubscribe();
      if (retryTimeoutRef.current !== null) {
        clearTimeout(retryTimeoutRef.current);
        retryTimeoutRef.current = null;
      }
    };
  }, [memoizedDocRef, options?.suppressGlobalError, retryAttempt]);

  return { data, isLoading, error };
}
