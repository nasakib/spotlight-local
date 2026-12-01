import { getBusinessProfileByBusinessId } from '@/features/business/server/db';
import { createLogger } from '@/lib/logger';

const log = createLogger('actor-auth');

export async function assertActorOwnership(
  authUserId: string,
  actorId: string,
  actorType?: 'USER' | 'BUSINESS'
) {
  if (!actorId) {
    throw new Error('Expected actor ID must be provided.');
  }

  if (actorType !== 'BUSINESS' && authUserId === actorId) {
    return;
  }

  if (actorType === 'USER') {
    log.warn(`[Auth] User ID mismatch. Expected ${actorId}, got ${authUserId}`);
    throw new Error('Unauthorized access attempt.');
  }

  const businessProfile = await getBusinessProfileByBusinessId(actorId);
  if (businessProfile?.ownerId === authUserId) {
    return;
  }

  log.warn(`[Auth] Actor ownership mismatch. Actor ${actorId} is not owned by ${authUserId}`);
  throw new Error('Unauthorized access attempt.');
}
