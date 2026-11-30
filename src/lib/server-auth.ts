import { assertActorOwnership } from '@/lib/actor-auth';
import { getAdminAuth } from '@/lib/firebase-server';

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
    console.error('[Auth] Failed to verify ID token:', error);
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
    console.warn(`[Auth] User ID mismatch. Expected ${expectedUserId}, got ${decoded.uid}`);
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

/**
 * Returns the currently authenticated user session.
 * Stubbed for compilation.
 */
export async function requireUser() {
  return { uid: 'mock-user-id' };
}

