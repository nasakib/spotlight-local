
'use server';

import { sponsorItem } from '@/services/server/social/economics';
import { assertActorAccess } from '@/lib/server-auth';

export async function sponsorItemAction(
  idToken: string,
  actorId: string,
  actorType: 'USER' | 'BUSINESS',
  targetCollection: string,
  targetId: string
) {
  try {
    await assertActorAccess(idToken, actorId, actorType);
    const result = await sponsorItem(actorId, actorType, targetCollection, targetId);
    return result;
  } catch (e: unknown) {
    return { success: false, message: e instanceof Error ? e.message : 'Failed to sponsor item.' };
  }
}


