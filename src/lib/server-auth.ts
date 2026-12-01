import { assertActorOwnership } from '@/lib/actor-auth';
import { getAdminAuth } from '@/lib/firebase-server';
import { createLogger } from '@/lib/logger';

const log = createLogger('auth');

/**
 * Verifies a Firebase ID token and returns the decoded token payload.
 * Throws an error if the token is invalid or expired.
 */
export async function verifyIdToken(idToken: string) {
  if (!idToken) {
    throw new Error('No authentication token provided.');
  }

  try {
    const adminAuth = await getAdminAuth();
    const decodedToken = await adminAuth.verifyIdToken(idToken);
    return decodedToken;
  } catch (error) {
    log.warn('ID token verification failed', { error });
    throw new Error('Unauthorized or expired session.');
  }
}

/**
 * Asserts that the provided ID token belongs to the expected user ID.
 * Throws an error if they do not match.
 */
export async function assertUser(idToken: string, expectedUserId: string) {
  if (!expectedUserId) {
    throw new Error('Expected user ID must be provided.');
  }
  
  const decoded = await verifyIdToken(idToken);
  
  if (decoded.uid !== expectedUserId) {
    log.warn('user id mismatch', { expected: expectedUserId, actual: decoded.uid });
    throw new Error('Unauthorized access attempt.');
  }
  
  return decoded;
}

/**
 * Asserts that the provided ID token belongs to the expected actor.
 * Business actors are authorized through business ownership.
 */
export async function assertActorAccess(
  idToken: string,
  actorId: string,
  actorType?: 'USER' | 'BUSINESS'
) {
  const decoded = await verifyIdToken(idToken);
  await assertActorOwnership(decoded.uid, actorId, actorType);
  return decoded;
}



