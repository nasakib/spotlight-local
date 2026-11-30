'use server';

import { COLLECTIONS } from '@/lib/collections';
import { getAdminFirestore } from '@/lib/firebase-server';

export interface BusinessTaxStateSummary {
  state: string;
  totalTax: number;
  stateTax: number;
  localTax: number;
  serviceTax: number;
  greenTax: number;
}

export interface BusinessTaxCollectionSummary {
  businessId: string;
  totalTaxCollected: number;
  stateTaxCollected: number;
  localTaxCollected: number;
  serviceTaxCollected: number;
  greenTaxCollected: number;
  states: BusinessTaxStateSummary[];
}

function toMoney(value: unknown): number {
  const parsed = Number(value || 0);
  if (!Number.isFinite(parsed)) return 0;
  return Number(parsed.toFixed(2));
}

export async function getBusinessTaxCollectionSummary(
  ownerId: string,
  businessId: string
): Promise<BusinessTaxCollectionSummary> {
  const db = await getAdminFirestore();

  if (!ownerId) {
    throw new Error('User is not authenticated.');
  }
  if (!businessId) {
    throw new Error('Business ID is required.');
  }

  const businessSnap = await db.collection(COLLECTIONS.BUSINESSES).doc(businessId).get();
  if (!businessSnap.exists) {
    throw new Error('Business profile not found.');
  }
  const businessOwnerId = businessSnap.data()?.ownerId;
  if (typeof businessOwnerId === 'string' && businessOwnerId !== ownerId) {
    throw new Error('You can only view tax summaries for your own business.');
  }

  const txSnapshot = await db
    .collection(COLLECTIONS.TRANSACTIONS)
    .where('referenceId', '==', businessId)
    .get();

  const stateTotals = new Map<string, BusinessTaxStateSummary>();
  let totalTaxCollected = 0;
  let stateTaxCollected = 0;
  let localTaxCollected = 0;
  let serviceTaxCollected = 0;
  let greenTaxCollected = 0;

  txSnapshot.docs.forEach((doc) => {
    const data = doc.data() as Record<string, unknown>;
    if (data.status !== 'completed' || data.referenceType !== 'business') {
      return;
    }

    const fallbackState = typeof data.taxState === 'string' ? data.taxState : 'NA';
    const breakdown = data.taxBreakdown as Record<string, unknown> | undefined;
    const state = (typeof breakdown?.state === 'string' ? breakdown.state : fallbackState).toUpperCase();

    const stateTax = toMoney(breakdown?.stateTax);
    const localTax = toMoney(breakdown?.localTax);
    const serviceTax = toMoney(breakdown?.serviceTax);
    const greenTax = toMoney(breakdown?.greenTax);
    const totalTax = toMoney(data.taxAmount ?? breakdown?.totalTax);

    if (totalTax <= 0) {
      return;
    }

    totalTaxCollected = Number((totalTaxCollected + totalTax).toFixed(2));
    stateTaxCollected = Number((stateTaxCollected + stateTax).toFixed(2));
    localTaxCollected = Number((localTaxCollected + localTax).toFixed(2));
    serviceTaxCollected = Number((serviceTaxCollected + serviceTax).toFixed(2));
    greenTaxCollected = Number((greenTaxCollected + greenTax).toFixed(2));

    const current = stateTotals.get(state) || {
      state,
      totalTax: 0,
      stateTax: 0,
      localTax: 0,
      serviceTax: 0,
      greenTax: 0,
    };

    stateTotals.set(state, {
      state,
      totalTax: Number((current.totalTax + totalTax).toFixed(2)),
      stateTax: Number((current.stateTax + stateTax).toFixed(2)),
      localTax: Number((current.localTax + localTax).toFixed(2)),
      serviceTax: Number((current.serviceTax + serviceTax).toFixed(2)),
      greenTax: Number((current.greenTax + greenTax).toFixed(2)),
    });
  });

  return {
    businessId,
    totalTaxCollected,
    stateTaxCollected,
    localTaxCollected,
    serviceTaxCollected,
    greenTaxCollected,
    states: Array.from(stateTotals.values()).sort((a, b) => b.totalTax - a.totalTax),
  };
}

