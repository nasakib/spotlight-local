'use server';

import { 
  joinPublicPlan as joinPublicPlanInDb,
  getAllPublicPlans as getAllPublicPlansInDb
} from '@/services/server/firestore';
import type { PublicPlanParticipant } from '@/lib/types';
import { z } from 'zod';

const JoinPlanSchema = z.object({
  planId: z.string().min(1),
  participant: z.custom<PublicPlanParticipant>(),
});

export async function joinPublicPlan(
  planId: string,
  participant: PublicPlanParticipant
): Promise<{ error?: string; success?: boolean }> {
  try {
    const validated = JoinPlanSchema.parse({ planId, participant });
    await joinPublicPlanInDb(validated.planId, validated.participant);
    return { success: true };
  } catch (e: unknown) {
    if (e instanceof z.ZodError) {
      return { error: `Invalid input: ${e.errors.map((err) => err.message).join(', ')}` };
    }
    return { error: e instanceof Error ? e.message : 'Failed to join plan.' };
  }
}

export async function getAllPublicPlansAction() {
  try {
    const plans = await getAllPublicPlansInDb();
    return { plans };
  } catch (e: unknown) {
    return { error: e instanceof Error ? e.message : 'Failed to fetch public plans.' };
  }
}

export async function deletePublicPlanAction(planId: string, userId: string) {
  try {
    const { deletePublicPlan: deletePublicPlanInDb } = await import('@/services/server/firestore/public-plans');
    await deletePublicPlanInDb(planId, userId);
    return { success: true };
  } catch (e: unknown) {
    return { error: e instanceof Error ? e.message : 'Failed to delete plan.' };
  }
}

export async function getActorPlansAction(userId: string) {
  try {
    const { getPlansByActorId } = await import('@/services/server/firestore/public-plans');
    const plans = await getPlansByActorId(userId);
    return { plans };
  } catch (e: unknown) {
    return { error: e instanceof Error ? e.message : 'Failed to fetch user plans.' };
  }
}

/**
 * Gets ALL plans for the current user — both public (proposed) and personal (saved).
 * Returns them in a unified format for the plan picker in post creation.
 */
export async function getMyPlansAction(userId: string) {
  try {
    const { getPlansByActorId } = await import('@/services/server/firestore/public-plans');
    const { getSavedPlans } = await import('@/services/server/firestore/conditional-plans');

    // Fetch independently — don't let one failure kill both
    const [publicResult, savedResult] = await Promise.allSettled([
      getPlansByActorId(userId),
      getSavedPlans(userId),
    ]);

    const publicPlans = publicResult.status === 'fulfilled' ? publicResult.value : [];
    const savedPlans = savedResult.status === 'fulfilled' ? savedResult.value : [];

    if (publicResult.status === 'rejected') {
      console.error('Failed to fetch public plans:', publicResult.reason);
    }
    if (savedResult.status === 'rejected') {
      console.error('Failed to fetch saved plans:', savedResult.reason);
    }

    // Merge into a unified PublicPlan-like shape
    const unified = [
      ...(publicPlans || []).map(pp => ({ ...pp, _source: 'public' as const })),
      ...(savedPlans || []).map(sp => ({
        id: sp.id,
        publicTitle: sp.title || 'Untitled Plan',
        summary: sp.description || '',
        activities: (sp.activities || []).map((a: string) => ({ time: '', description: a })),
        proposer: { userId, userName: '', userPhotoURL: null },
        maxAttendees: 1,
        participants: [],
        createdAt: sp.createdAt || new Date().toISOString(),
        _source: 'saved' as const,
      })),
    ];

    return { plans: unified };
  } catch (e: unknown) {
    return { error: e instanceof Error ? e.message : 'Failed to fetch your plans.' };
  }
}



