'use server';

import { addSavedPlan, getSavedPlans, deleteSavedPlan } from '@/services/server/firestore';
import type { SavedPlan, PlanIdea, SavedPlanConditions } from '@/lib/types';

export async function savePlanAction(
  userId: string,
  plan: PlanIdea,
  conditions: SavedPlanConditions
): Promise<{ planId?: string; error?: string }> {
  if (!userId) return { error: 'Authentication required.' };
  try {
    const planId = await addSavedPlan(userId, plan, conditions);
    return { planId };
  } catch (e) {
    return { error: e instanceof Error ? e.message : 'Failed to save plan.' };
  }
}

export async function getSavedPlansAction(userId: string): Promise<{ plans?: SavedPlan[]; error?: string }> {
  if (!userId) return { error: 'Authentication required.' };
  try {
    const plans = await getSavedPlans(userId);
    return JSON.parse(JSON.stringify({ plans }));
  } catch (e) {
    return { error: e instanceof Error ? e.message : 'Failed to load saved plans.' };
  }
}

export async function deleteSavedPlanAction(
  userId: string,
  planId: string
): Promise<{ error?: string }> {
  if (!userId) return { error: 'Authentication required.' };
  try {
    await deleteSavedPlan(userId, planId);
    return {};
  } catch (e) {
    return { error: e instanceof Error ? e.message : 'Failed to delete plan.' };
  }
}

