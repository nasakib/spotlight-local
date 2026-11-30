'use server';

import { authedAction } from '@/lib/authed-action';
import { computeDemandSignal, getDemandSignal } from '@/services/server/firestore/demand';
import type { DemandSignal } from '@/lib/types';

export const computeDemandSignalAction = authedAction(
  async (
    userId: string,
    businessId: string
  ): Promise<{ signal?: DemandSignal; error?: string }> => {
    try {
      const signal = await computeDemandSignal(businessId);
      return JSON.parse(JSON.stringify({ signal }));
    } catch (e: unknown) { return { error: e instanceof Error ? e.message : 'Failed.' }; }
  }
);

export async function getDemandSignalAction(
  businessId: string
): Promise<{ signal?: DemandSignal | null; error?: string }> {
  try {
    const signal = await getDemandSignal(businessId);
    return JSON.parse(JSON.stringify({ signal }));
  } catch (e: unknown) { return { error: e instanceof Error ? e.message : 'Failed.' }; }
}

