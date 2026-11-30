'use client';

import { useCallback, useState, useRef, useEffect } from 'react';

interface UseAsyncFlowOptions<Result> {
  onSuccess?: (result: Result) => void;
  onError?: (error: Error) => void;
  autoReset?: boolean;
}

export function useAsyncFlow<Args extends unknown[], Result>(
  asyncFn: (...args: Args) => Promise<Result>,
  options: UseAsyncFlowOptions<Result> = {}
) {
  const { onSuccess, onError, autoReset = false } = options;
  const [isLoading, setIsLoading] = useState(false);
  
  // Use refs for callbacks to avoid re-creating the 'run' function
  // when the caller passes un-memoized functions.
  const onSuccessRef = useRef(onSuccess);
  const onErrorRef = useRef(onError);
  const asyncFnRef = useRef(asyncFn);

  useEffect(() => {
    onSuccessRef.current = onSuccess;
    onErrorRef.current = onError;
    asyncFnRef.current = asyncFn;
  }, [onSuccess, onError, asyncFn]);

  const run = useCallback(async (
    ...args: Args
  ) => {
    setIsLoading(true);
    try {
      const result = await asyncFnRef.current(...args);
      onSuccessRef.current?.(result);
      return result;
    } catch (error) {
      const err = error instanceof Error ? error : new Error('Unknown error');
      onErrorRef.current?.(err);
      throw err;
    } finally {
      if (!autoReset) {
        setIsLoading(false);
      }
    }
  }, [autoReset]);

  const reset = useCallback(() => setIsLoading(false), []);

  return { run, isLoading, reset };
}

