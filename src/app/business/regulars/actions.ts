'use server';

import { authedAction } from '@/lib/authed-action';
import { getRegularStatus, getRegularsForBusiness, revokeRegularStatus, recordVisit } from '@/services/server/firestore/regulars';
import type { RegularStatus } from '@/lib/types';

export async function getRegularStatusAction(
  userId: string, businessId: string
): Promise<{ status?: RegularStatus | null; error?: string }> {
  try {
    const status = await getRegularStatus(userId, businessId);
    return JSON.parse(JSON.stringify({ status }));
  } catch (e: unknown) { return { error: e instanceof Error ? e.message : 'Failed.' }; }
}

export async function getRegularsForBusinessAction(
  businessId: string
): Promise<{ regulars?: RegularStatus[]; error?: string }> {
  try {
    const regulars = await getRegularsForBusiness(businessId);
    return JSON.parse(JSON.stringify({ regulars }));
  } catch (e: unknown) { return { error: e instanceof Error ? e.message : 'Failed.' }; }
}

export const revokeRegularStatusAction = authedAction(
  async (
    userId: string, businessId: string
  ): Promise<{ success?: boolean; error?: string }> => {
    try { await revokeRegularStatus(userId, businessId); return { success: true }; }
    catch (e: unknown) { return { error: e instanceof Error ? e.message : 'Failed.' }; }
  }
);

export const recordVisitAction = authedAction(
  async (
    userId: string, businessId: string
  ): Promise<{ status?: RegularStatus; error?: string }> => {
    try {
      const status = await recordVisit(userId, businessId);
      return JSON.parse(JSON.stringify({ status }));
    } catch (e: unknown) { return { error: e instanceof Error ? e.message : 'Failed.' }; }
  }
);

