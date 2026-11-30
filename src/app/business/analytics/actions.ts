'use server';

import { authedAction } from '@/lib/authed-action';
import { ai, GEMINI_FLASH_MODEL } from '@/ai/genkit';
import type { BusinessIncentive } from '@/lib/types';
import {
  addBusinessIncentive,
  getBusinessProfileByBusinessId,
  getInventoryForBusiness,
  setBusinessIncentiveStatus,
} from '@/services/server/firestore';
import { calculateSalesTaxBreakdown, getBusinessTaxCollectionSummary } from '@/services/server/finance';

function extractStateFromAddress(address: string | undefined): string | undefined {
  if (!address) return undefined;

  const suffixMatch = address.match(/\b([A-Za-z]{2})\s*\d{0,5}(?:-\d{4})?\s*$/);
  if (suffixMatch?.[1]) {
    return suffixMatch[1].toUpperCase();
  }

  const commaParts = address.split(',').map((part) => part.trim()).filter(Boolean);
  const lastPart = commaParts[commaParts.length - 1];
  if (lastPart && lastPart.length === 2) {
    return lastPart.toUpperCase();
  }

  return undefined;
}

export const createBusinessIncentiveAction = authedAction(
  async (
    ownerId: string,
    businessId: string,
    incentive: {
      title: string;
      description?: string;
      type: BusinessIncentive['type'];
      value: number;
      threshold?: number;
    }
  ): Promise<{ incentive?: BusinessIncentive; error?: string }> => {
    try {
      const created = await addBusinessIncentive(ownerId, businessId, incentive);
      return { incentive: created };
    } catch (error) {
      return { error: error instanceof Error ? error.message : 'Failed to create incentive.' };
    }
  }
);

export const toggleBusinessIncentiveAction = authedAction(
  async (
    ownerId: string,
    businessId: string,
    incentiveId: string,
    isActive: boolean
  ): Promise<{ incentives?: BusinessIncentive[]; error?: string }> => {
    try {
      const incentives = await setBusinessIncentiveStatus(ownerId, businessId, incentiveId, isActive);
      return { incentives };
    } catch (error) {
      return { error: error instanceof Error ? error.message : 'Failed to update incentive.' };
    }
  }
);

export const askBusinessAdvisorAction = authedAction(
  async (
    ownerId: string,
    businessId: string,
    question: string
  ): Promise<{
    answer?: string;
    taxPreview?: {
      state: string;
      totalTax: number;
      stateTax: number;
      localTax: number;
      serviceTax: number;
      greenTax: number;
    };
    error?: string;
  }> => {
    if (!ownerId || !businessId || !question.trim()) {
      return { error: 'Owner, business, and question are required.' };
    }

    try {
      const profile = await getBusinessProfileByBusinessId(businessId);
      if (!profile) {
        return { error: 'Business profile not found.' };
      }
      if (profile.ownerId !== ownerId) {
        return { error: 'You can only query your own businesses.' };
      }

      const inventory = await getInventoryForBusiness(ownerId, businessId);
      const activeIncentives = (profile.incentives || []).filter((entry) => entry.isActive);

      const taxState = extractStateFromAddress(profile.address || '') || 'CA';
      const taxPreview = calculateSalesTaxBreakdown({
        state: taxState,
        subtotalAmount: 100,
        mode: 'mixed',
        serviceAmount: 30,
        localRate: 0.015,
      });

      const response = await ai.generate({
        model: GEMINI_FLASH_MODEL,
        config: {
          temperature: 0.4,
        },
        system: `You are Spotlight Local's local-first business advisor.
Prioritize practical recommendations that improve neighborhood retention, recurring local visits, and local partnerships.
When giving marketing suggestions, tie each suggestion to measurable outcomes and mention likely costs in platform credits.
Keep advice concise, tactical, and suitable for a small local business owner.`,
        prompt: `Business: ${profile.name}\nAddress: ${profile.address}\nDescription: ${profile.description || 'n/a'}\n
Active incentives: ${activeIncentives.length > 0 ? activeIncentives.map((entry) => `${entry.title} (${entry.type}, value=${entry.value}, threshold=${entry.threshold})`).join('; ') : 'none'}\nInventory count: ${inventory.length}\nEstimated mixed-tax preview for ${taxPreview.state}: total tax on $100 is $${taxPreview.totalTax.toFixed(2)}.\n
Owner question: ${question}`,
      });

      return {
        answer: response.text || 'No response generated.',
        taxPreview: {
          state: taxPreview.state,
          totalTax: taxPreview.totalTax,
          stateTax: taxPreview.stateTax,
          localTax: taxPreview.localTax,
          serviceTax: taxPreview.serviceTax,
          greenTax: taxPreview.greenTax,
        },
      };
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Advisor request failed.';
      if (message.includes('RESOURCE_EXHAUSTED') || message.includes('429')) {
        return { error: 'AI request limit reached. Please try again shortly.' };
      }
      return { error: message };
    }
  }
);

export const getBusinessTaxSummaryAction = authedAction(
  async (
    ownerId: string,
    businessId: string
  ): Promise<{
    summary?: {
      totalTaxCollected: number;
      stateTaxCollected: number;
      localTaxCollected: number;
      serviceTaxCollected: number;
      greenTaxCollected: number;
      states: Array<{
        state: string;
        totalTax: number;
        stateTax: number;
        localTax: number;
        serviceTax: number;
        greenTax: number;
      }>;
    };
    error?: string;
  }> => {
    try {
      const summary = await getBusinessTaxCollectionSummary(ownerId, businessId);
      return {
        summary: {
          totalTaxCollected: summary.totalTaxCollected,
          stateTaxCollected: summary.stateTaxCollected,
          localTaxCollected: summary.localTaxCollected,
          serviceTaxCollected: summary.serviceTaxCollected,
          greenTaxCollected: summary.greenTaxCollected,
          states: summary.states,
        },
      };
    } catch (error) {
      return { error: error instanceof Error ? error.message : 'Failed to load tax summary.' };
    }
  }
);

