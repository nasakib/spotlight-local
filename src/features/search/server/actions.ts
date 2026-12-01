
'use server';

import {
  SearchAndSelectBestEstablishmentInputSchema,
  EstablishmentSchema,
  AIResultSchema,
  SearchAndSelectBestEstablishmentInput,
  SearchAndSelectBestEstablishmentResult,
} from '@/lib/types';
import { z } from 'zod';
import { getSavedSpotsByUserId, getBusinessProfileById } from '@/services/server/firestore';
import { getBusinessPhotosForPlace } from '@/features/business/server/db';
import { searchGoogleMaps } from '@/services/google-maps';
import { ai, GEMINI_FLASH_MODEL } from '@/ai/genkit';

async function selectBestEstablishmentFlow(
  input: {
    establishments: z.infer<typeof EstablishmentSchema>[];
    preferences?: string;
    savedSpots: z.infer<typeof EstablishmentSchema>[];
    budget?: number;
    isSurpriseMe?: boolean;
  }
): Promise<z.infer<typeof AIResultSchema> | null> {
  try {
    const selectBestEstablishmentPrompt = ai.definePrompt({
      name: 'selectBestEstablishmentPrompt',
      model: GEMINI_FLASH_MODEL,
      output: { schema: AIResultSchema },
      prompt: `You are an expert local guide. Your task is to select the single best establishment from the provided list based on the user's preferences and profile and return it as a JSON object. You must include the placeId from the provided establishment list.

        {{#if isSurpriseMe}}
        CRITICAL INSTRUCTION: The user has requested a "Surprise Me" (wildcard) recommendation. You MUST actively ignore their normal preferences and heavily deviate from their past saved spots. Pick something completely different, highly-rated, and unique that they wouldn't normally try.
        {{else}}
        User Preferences: {{preferences}}
        {{/if}}
        
        {{#if budget}}
        User Budget: Around $\{{budget}} per person
        {{/if}}
        
        User Profile (based on previously saved spots):
        {{userProfileText}}

        Establishment List (JSON):
        {{{establishmentsJSON}}}

        {{#if isSurpriseMe}}
        Analyze the list and select the one that is the MOST surprising and different from their profile. Provide a compelling "reason" for your choice, explaining why this wildcard option is worth breaking their normal routine for.
        {{else}}
        Analyze the list and select the one that is the absolute best fit for the user. Provide a compelling "reason" for your choice, explaining why it's the perfect match based on the user's stated preferences, budget, and past behavior.
        {{/if}}

        You must only return a single JSON object that conforms to the AIResult schema. Do not wrap it in markdown.`,
    });

      const userProfileText =
        input.savedSpots.length > 0
          ? `The user has previously saved these spots: ${input.savedSpots
              .map((s) => s.name)
              .join(', ')}.`
          : 'The user has no saved spots yet.';

      const { output } = await selectBestEstablishmentPrompt({
        preferences: input.preferences || 'None provided',
        budget: input.budget,
        userProfileText,
        establishmentsJSON: JSON.stringify(input.establishments),
        isSurpriseMe: input.isSurpriseMe,
      });

      return output;
  } catch (error) {
    console.error('[AI] selectBestEstablishmentFlow failed:', error);
    // Return null to indicate failure, allowing the caller to handle it.
    return null;
  }
}

async function findBestPlaceFlow(
  input: SearchAndSelectBestEstablishmentInput
): Promise<{ result?: SearchAndSelectBestEstablishmentResult; error?: string }> {
  try {
    const parsedInput =
      SearchAndSelectBestEstablishmentInputSchema.safeParse(input);
    if (!parsedInput.success) {
      const errorMessage = `Invalid input: ${parsedInput.error.errors
        .map((e) => e.message)
        .join(', ')}`;
      return { error: errorMessage };
    }

    // Start Maps search and User data fetching in parallel
    const [establishments, savedSpots] = await Promise.all([
      searchGoogleMaps(parsedInput.data, true), // skipSummaries: true for speed
      parsedInput.data.userId ? getSavedSpotsByUserId(parsedInput.data.userId) : Promise.resolve([])
    ]);
    
    // For each result, check if it has a business profile and attach promotions/menu
    const establishmentsWithPromos = await Promise.all(
      establishments.map(async (place) => {
        const businessProfile = await getBusinessProfileById(place.placeId);
        if (businessProfile && businessProfile.adIsActive) {
          return {
            ...place,
            menu: businessProfile.menu,
            promotions: businessProfile.promotions,
            endOfDayDeals: businessProfile.endOfDayDeals,
            adTier: businessProfile.adTier,
            sponsored: true, // Mark it as having a promotion
          };
        }
        return place;
      })
    );


    if (establishmentsWithPromos.length === 0) {
      return { result: { bestResult: null, otherResults: [] } };
    }

    // Get the AI recommendation
    const bestResultAI = await selectBestEstablishmentFlow({
      establishments: establishmentsWithPromos,
      preferences: parsedInput.data.preferences,
      budget: parsedInput.data.budget,
      isSurpriseMe: parsedInput.data.isSurpriseMe,
      savedSpots: savedSpots as unknown as z.infer<typeof EstablishmentSchema>[], // Cast due to internal type mismatch in firestore.ts return
    });

    // If the AI fails, gracefully degrade by just showing all results.
    if (!bestResultAI) {
      return {
        result: {
          bestResult: null,
          otherResults: establishmentsWithPromos,
        },
      };
    }

    const bestResult = establishmentsWithPromos.find(
      (e) => e.placeId === bestResultAI.placeId
    );

    if (!bestResult) {
      return {
        result: {
          bestResult: null,
          otherResults: establishmentsWithPromos,
        },
      };
    }

    // Summarize the BEST result now that we've picked it (if not already summarized)
    // Also summarize the top 2 otherResults in the background to provide a good UX
    const { summarizePlaceFlow } = await import('@/services/google-maps');
    
    const otherResults = establishmentsWithPromos.filter(
      (r) => r.placeId !== bestResultAI.placeId
    );

    // Summarize best result + top 2 other results in parallel
    const summariesToFetch = [
      { place: bestResult, isBest: true },
      ...otherResults.slice(0, 2).map(r => ({ place: r, isBest: false }))
    ];

    await Promise.all(summariesToFetch.map(async (item) => {
      if (item.place.description === 'Review summarization is currently unavailable.' || item.isBest) {
        item.place.description = await summarizePlaceFlow({
          name: item.place.name,
          reviewData: item.place.reviewData,
        });
      }
    }));

    return { result: { bestResult: { ...bestResult, placeId: bestResult.placeId!, reason: bestResultAI.reason }, otherResults } };
  } catch (error: unknown) {
    let errorMessage =
      error instanceof Error ? error.message : 'An unknown error occurred in the findBestPlace action.';
    if (error instanceof Error && error.cause) {
      errorMessage += ` Cause: ${error.cause}`;
    }
    return { error: errorMessage };
  }
}


export async function findBestPlace(
  input: SearchAndSelectBestEstablishmentInput
): Promise<{ result?: SearchAndSelectBestEstablishmentResult; error?: string }> {
  return findBestPlaceFlow(input);
}

/**
 * Just finds establishments without picking the best one or summarizing reviews.
 * Used for fast initial loading.
 */
export async function findPlacesOnlyAction(
  input: SearchAndSelectBestEstablishmentInput
): Promise<{ establishments?: z.infer<typeof EstablishmentSchema>[]; error?: string }> {
  try {
    const parsedInput = SearchAndSelectBestEstablishmentInputSchema.safeParse(input);
    if (!parsedInput.success) return { error: 'Invalid input' };

    const establishments = await searchGoogleMaps(parsedInput.data, true);
    
    // Attach promotions and owner-uploaded photos. A business profile photo is
    // the most accurate image we have, so it wins over the generic place image.
    const withPromos = await Promise.all(
      establishments.map(async (place) => {
        const businessProfile = await getBusinessProfileById(place.placeId);
        const ownerPhotos = await getBusinessPhotosForPlace(place.placeId, place.name);
        const enriched = ownerPhotos.length > 0
          ? { ...place, photoUrls: ownerPhotos.slice(0, 5) }
          : place;

        if (businessProfile && businessProfile.adIsActive) {
          return { ...enriched, sponsored: true, adTier: businessProfile.adTier };
        }
        return enriched;
      })
    );

    return { establishments: withPromos };
  } catch (error) {
    return { error: error instanceof Error ? error.message : 'Search failed' };
  }
}

/**
 * Picks the best establishment from a pre-fetched list and summarizes it.
 */
export async function selectBestFromListAction(
  input: {
    establishments: z.infer<typeof EstablishmentSchema>[];
    preferences?: string;
    budget?: number;
    userId?: string;
    isSurpriseMe?: boolean;
  }
): Promise<{ bestResult?: z.infer<typeof AIResultSchema>; otherResults?: z.infer<typeof EstablishmentSchema>[]; error?: string }> {
  try {
    const savedSpots = input.userId ? await getSavedSpotsByUserId(input.userId) : [];
    
    let bestResultAI = null;
    try {
      bestResultAI = await selectBestEstablishmentFlow({
        establishments: input.establishments,
        preferences: input.preferences,
        budget: input.budget,
        isSurpriseMe: input.isSurpriseMe,
        savedSpots: savedSpots as unknown as z.infer<typeof EstablishmentSchema>[],
      });
    } catch (e) {
      console.error('Best establishment AI failed:', e);
    }

    const { summarizePlaceFlow } = await import('@/services/google-maps');
    
    // Always try to summarize the top 3 results, regardless of whether best pick succeeded
    const topResults = input.establishments.slice(0, 3);
    await Promise.all(topResults.map(async (place) => {
      if (!place.description || place.description === 'Loading AI summary...') {
        place.description = await summarizePlaceFlow({
          name: place.name,
          reviewData: place.reviewData,
        });
      }
    }));

    if (bestResultAI) {
      const fullEstablishment = input.establishments.find(e => e.placeId === bestResultAI!.placeId);
      if (fullEstablishment) {
        const otherResults = input.establishments.filter(e => e.placeId !== bestResultAI!.placeId);
        return { 
          bestResult: { 
            ...fullEstablishment, 
            placeId: fullEstablishment.placeId!, 
            reason: bestResultAI.reason,
            description: fullEstablishment.description 
          },
          otherResults
        };
      }
    }

    // If AI failed or best result not found, just return the updated list as otherResults
    return { otherResults: input.establishments, error: bestResultAI ? 'Best result not found in list' : 'AI selection failed' };
  } catch (error) {
    return { otherResults: input.establishments, error: error instanceof Error ? error.message : 'Selection failed' };
  }
}

