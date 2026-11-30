'use client';

import { useState, useEffect, useRef } from 'react';
import {
  Query,
  onSnapshot,
  DocumentData,
  FirestoreError,
  QuerySnapshot,
  CollectionReference,
} from 'firebase/firestore';
import { errorEmitter } from '@/shared/providers/firebase/error-emitter';
import { FirestorePermissionError } from '@/shared/providers/firebase/errors';
import {
  getListenerRetryDelayMs,
  isPermissionDeniedFirestoreError,
  shouldRetryFirestoreListener,
} from './listener-resilience';

/** Utility type to add an 'id' field to a given type T. */
export type WithId<T> = T & { id: string };

/**
 * Interface for the return value of the useCollection hook.
 * @template T Type of the document data.
 */
export interface UseCollectionResult<T> {
  data: WithId<T>[] | null; // Document data with ID, or null.
  isLoading: boolean;       // True if loading.
  error: FirestoreError | Error | null; // Error object, or null.
}

/* Internal implementation of Query:
  https://github.com/firebase/firebase-js-sdk/blob/c5f08a9bc5da0d2b0207802c972d53724ccef055/packages/firestore/src/lite-api/reference.ts#L143
*/
export interface InternalQuery extends Query<DocumentData> {
  _query?: {
    path: {
      canonicalString: () => string;
      toString: () => string;
    }
  }
}

/**
 * React hook to subscribe to a Firestore collection or query in real-time.
 * Handles nullable references/queries.
 * 
 *
 * IMPORTANT! YOU MUST MEMOIZE the inputted memoizedTargetRefOrQuery or BAD THINGS WILL HAPPEN
 * use useMemo to memoize it per React guidence.  Also make sure that it's dependencies are stable
 * references
 *  
 * @template T Optional type for document data. Defaults to any.
 * @param {CollectionReference<DocumentData> | Query<DocumentData> | null | undefined} targetRefOrQuery -
 * The Firestore CollectionReference or Query. Waits if null/undefined.
 * @returns {UseCollectionResult<T>} Object with data, isLoading, error.
 */
export function useCollection<T = unknown>(
    memoizedTargetRefOrQuery: CollectionReference<DocumentData> | Query<DocumentData> | null | undefined,
    options?: { suppressGlobalError?: boolean }
): UseCollectionResult<T> {
  type ResultItemType = WithId<T>;
  type StateDataType = ResultItemType[] | null;

  const [data, setData] = useState<StateDataType>(null);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [error, setError] = useState<FirestoreError | Error | null>(null);
  const [retryAttempt, setRetryAttempt] = useState<number>(0);
  const retryTimeoutRef = useRef<number | null>(null);

  useEffect(() => {
    if (!memoizedTargetRefOrQuery) {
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
      memoizedTargetRefOrQuery,
      (snapshot: QuerySnapshot<DocumentData>) => {
        if (!isActive) return;

        const results: ResultItemType[] = [];
        for (const doc of snapshot.docs) {
          results.push({ ...(doc.data() as T), id: doc.id });
        }
        setData(results);
        setRetryAttempt((current) => (current === 0 ? current : 0));
        setError(null);
        setIsLoading(false);
      },
      (listenerError: FirestoreError) => {
        if (!isActive) return;

        let path = '[unknown query path]';
        try {
          if (memoizedTargetRefOrQuery.type === 'collection') {
            path = (memoizedTargetRefOrQuery as CollectionReference).path;
          } else {
            const internalQuery = memoizedTargetRefOrQuery as unknown as InternalQuery;
            // More defensive access to internal properties
            const queryPath = internalQuery._query?.path;
            if (queryPath) {
              if (typeof queryPath.canonicalString === 'function') {
                path = queryPath.canonicalString();
              } else if (typeof queryPath.toString === 'function') {
                path = queryPath.toString();
              }
            }
          }
        } catch (e) {
          console.error('Error extracting path for Firestore error:', e);
        }

        if (isPermissionDeniedFirestoreError(listenerError)) {
          const contextualError = new FirestorePermissionError({
            operation: 'list',
            path,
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
  }, [memoizedTargetRefOrQuery, options?.suppressGlobalError, retryAttempt]);
  
  return { data, isLoading, error };
}
