import { verifyIdToken } from '@/lib/server-auth';

/**
 * A higher-order function that wraps a Server Action to enforce authentication.
 * 
 * It expects the first parameter from the client to be a Firebase `idToken` string.
 * It decodes the token and passes the `uid` as the first argument to the wrapped function.
 * If authentication fails, it catches the error and returns a standard `{ error: string }`.
 * 
 * @param actionFn The inner Server Action to wrap, which expects `userId` as its first parameter.
 * @returns A wrapped Server Action that expects `idToken` as its first parameter.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function authedAction<Args extends any[], ReturnType>(
  actionFn: (userId: string, ...args: Args) => Promise<ReturnType>
) {
  return async (idToken: string, ...args: Args): Promise<ReturnType> => {
    try {
      const decodedToken = await verifyIdToken(idToken);
      return await actionFn(decodedToken.uid, ...args);
    } catch (error) {
      console.error('[authedAction] Authentication failed:', error);
      return { error: 'Unauthorized or expired session.' } as ReturnType;
    }
  };
}

