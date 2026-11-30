
import { EventRecommendationInputSchema, EventRecommendationOutputSchema } from '@/lib/types';
import type { EventRecommendation } from '@/lib/types';
import { z } from 'zod';
import { getSavedSpotsByUserId } from '@/services/server/firestore';
import { ai, GEMINI_FLASH_MODEL } from '@/ai/genkit';
import { toUserFacingAiError } from '@/ai/errors';
import { searchGoogleMaps } from '@/services/google-maps';

async function getEventRecommendationsFlow(
  userId: string,
  location: string
): Promise<{ error?: string; recommendations?: EventRecommendation[] }> {
  try {
    const validatedInput = EventRecommendationInputSchema.parse({
      userId,
      location,
    });
    
    const savedSpots = await getSavedSpotsByUserId(validatedInput.userId);
    const savedSpotsText =
      savedSpots.length > 0
        ? savedSpots.map((spot) => spot.name).join(', ')
        : 'No saved spots yet.';

    const queries = ['live music venues', 'art galleries', 'tribe centers', 'local theaters'];
    
    const searchPromises = queries.map(query => searchGoogleMaps({
        placeType: query,
        locationQuery: validatedInput.location,
        distance: 10, // 10-mile radius for events
    }));

    const searchResults = (await Promise.all(searchPromises)).flat();
    const uniqueResults = Array.from(new Map(searchResults.map(item => [item.placeId, item])).values());

    const eventRecommendationPrompt = ai.definePrompt({
        name: 'eventRecommendationPrompt',
        model: GEMINI_FLASH_MODEL,
        output: {
            schema: EventRecommendationOutputSchema,
        },
        prompt: `You are a local event expert. Your task is to recommend 3 real or highly plausible upcoming events near ${validatedInput.location}.
      
            Base your recommendations on the user's profile, which is inferred from their saved spots:
            User's Saved Spots: ${savedSpotsText}

            Here is a list of potential venues and places that might be hosting events:
            ---
            {{{venuesJSON}}}
            ---
            
            For each event, provide:
            - title: The name of the event.
            - description: A brief, engaging summary.
            - category: e.g., Music, Food, Art, Tribe.
            - date: A realistic upcoming date and time.
            - venue: The name of the location.
            - reason: A short explanation of why the user would like this event.
        `,
    });

    const { output } = await eventRecommendationPrompt({
        venuesJSON: JSON.stringify(uniqueResults, null, 2)
    });

    if (!output) {
      throw new Error('Failed to generate event recommendations.');
    }

    return { recommendations: output.events };
  } catch (e: unknown) {
    if (e instanceof z.ZodError) {
      return {
        error: `Invalid input: ${e.errors.map((err) => err.message).join(', ')}`,
      };
    }
    const errorMessage = toUserFacingAiError(e);
    return { error: errorMessage };
  }
}

export async function getEventRecommendations(
  userId: string,
  location: string
): Promise<{ error?: string; recommendations?: EventRecommendation[] }> {
    if (!userId) {
        return { error: "User authentication is required." };
    }
  return getEventRecommendationsFlow(userId, location);
}

