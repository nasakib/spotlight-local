
'use server';

import type { BusinessProfile } from '@/lib/types';
import { z } from 'zod';
import { searchGoogleMaps } from '@/services/google-maps';
import { getAllBusinessProfilesWithPromotions, getSavedSpotsByUserId } from '@/services/server/firestore';
import { ai, GEMINI_FLASH_MODEL } from '@/ai/genkit';

const RelevantDealsInputSchema = z.object({
  userId: z.string().min(1, 'User ID is required.'),
  location: z.string().min(1, 'Location is required'),
});

const DealsOutputSchema = z.object({
  deals: z.array(z.object({
    id: z.string().describe("The unique ID of the business profile"),
    reason: z.string().describe("A short explanation of why this deal is relevant to the user"),
  })),
});

async function getRelevantDealsFlow(
  userId: string,
  location: string
): Promise<{ error?: string; deals?: BusinessProfile[] }> {
  try {
    const validatedInput = RelevantDealsInputSchema.parse({ userId, location });

    const [allDeals, savedSpots, nearbyPlaces] = await Promise.all([
      getAllBusinessProfilesWithPromotions(),
      getSavedSpotsByUserId(validatedInput.userId),
      searchGoogleMaps({ placeType: 'restaurant OR cafe OR bar', locationQuery: location, distance: 5 })
    ]);

    if (allDeals.length === 0) {
      return { deals: [] };
    }
    
    const savedSpotsText = savedSpots.length > 0 ? savedSpots.map((spot) => spot.name).join(', ') : 'No saved spots.';

    const getRelevantDealsPrompt = ai.definePrompt({
      name: 'getRelevantDealsPrompt',
      model: GEMINI_FLASH_MODEL,
      output: {
        schema: DealsOutputSchema,
      },
      prompt: `You are a local deals expert. Your task is to analyze a list of business promotions and rank them based on relevance to the user's profile and proximity.

      User's Current Location: ${validatedInput.location}
      User's Profile (inferred from saved spots): ${savedSpotsText}

      List of ALL available deals (JSON):
      Each business may have a 'promotions' field for general deals and an 'endOfDayDeals' field for time-sensitive offers to reduce waste.
      ---
      {{{allDealsJSON}}}
      ---

      List of places near the user (for context of what's close):
      ---
      {{{nearbyPlacesJSON}}}
      ---

      Your task is to return a new JSON object containing a "deals" array. This array should be a SUBSET of the original list, ordered from most to least relevant.
      For each relevant deal, return its "id" and a short "reason" explaining why it was chosen.

      CRITERIA FOR RELEVANCE:
      1.  **Proximity:** Deals from businesses that are physically closer to the user's location are more relevant. Use the "nearbyPlacesJSON" list as a strong signal for what is close.
      2.  **Interest Match:** Deals from businesses that align with the user's saved spots are highly relevant. For example, if a user has saved many coffee shops, a promotion from a cafe is more relevant.
      3.  **Deal Type**: Give a significant boost in relevance to 'endOfDayDeals' as they are timely and high-value. If a business has both 'promotions' and 'endOfDayDeals', the end-of-day deal is usually more important to highlight.
      4.  Return no more than 10 of the most relevant deals.

      You must only return a single JSON object that conforms to the DealsOutput schema. Do not wrap it in markdown.`,
    });
    
    const { output } = await getRelevantDealsPrompt({
        allDealsJSON: JSON.stringify(allDeals),
        nearbyPlacesJSON: JSON.stringify(nearbyPlaces.map(p => p.name)),
    });

    if (!output) {
      throw new Error('The AI failed to generate relevant deals.');
    }

    // Post-process to map IDs back to the full business profiles
    const processedDeals = output.deals.map(deal => {
      const originalDeal = allDeals.find(d => d.id === deal.id);
      if (!originalDeal) return null;

      // The AI might return the object without a specific deal field, so we add it back.
      // Prioritize showing end-of-day deals if they exist.
      return {
        ...originalDeal,
        promotions: originalDeal.promotions,
        endOfDayDeals: originalDeal.endOfDayDeals,
      };
    }).filter(Boolean) as BusinessProfile[];

    return { deals: processedDeals };

  } catch (e: unknown) {
    const errorMessage =
      e instanceof Error ? e.message :
      'An unexpected error occurred while generating relevant deals.';
    if (e instanceof z.ZodError) {
      return {
        error: `Invalid input: ${e.errors.map((err) => err.message).join(', ')}`,
      };
    }
    return { error: errorMessage };
  }
}

export async function getRelevantDeals(
  userId: string,
  location: string
): Promise<{ error?: string; deals?: BusinessProfile[] }> {
    if (!userId) {
        return { error: "User authentication is required." };
    }
  return getRelevantDealsFlow(userId, location);
}

