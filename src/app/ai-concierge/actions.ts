
'use server';

import { ai, GEMINI_FLASH_MODEL } from '@/ai/genkit';
import { toUserFacingAiError } from '@/ai/errors';
import {
  InterestRecInputSchema,
  InterestRecommendationOutputSchema,
  InterestRecommendation,
} from '@/lib/types';
import { z } from 'zod';

const InterestRecServerInputSchema = InterestRecInputSchema.extend({
  userId: z.string(),
});

async function generateInterestRecommendationsFlow(
  interests: string,
  userId: string,
): Promise<{ error?: string; recommendations?: InterestRecommendation[] }> {
  try {
    const interestRecommendationPrompt = ai.definePrompt({
      name: 'interestRecommendationPrompt',
      model: GEMINI_FLASH_MODEL,
      input: {
        schema: InterestRecServerInputSchema,
      },
      output: {
        schema: InterestRecommendationOutputSchema,
      },
      prompt: `
              You are an expert local guide and concierge. Based on the user's provided interests, generate three creative and specific recommendations for activities, food, or cultural experiences.

              User's interests:
              "{{interests}}"

              For each recommendation, provide:
              - A category from: 'Food & Drink', 'Arts & Culture', 'Activities'.
              - A specific, actionable suggestion.
              - A brief reason explaining why it fits the user's interests.

              You must only return a single JSON object that conforms to the InterestRecommendationOutput schema and nothing else. Do not wrap it in markdown.
          `,
    });

    const ActionInputSchema = z
      .string()
      .min(10, { message: 'Please provide more details about your interests.' });
    const validatedInterests = ActionInputSchema.parse(interests);

    const { output } = await interestRecommendationPrompt({
      interests: validatedInterests,
      userId: userId,
    });

    if (!output) {
      throw new Error('The AI failed to generate recommendations.');
    }
    return { recommendations: output.recommendations };
  } catch (e) {
    if (e instanceof z.ZodError) {
      return {
        error: `Invalid input: ${e.errors.map((err) => err.message).join(', ')}`,
      };
    }
    if (e instanceof Error) {
        return { error: toUserFacingAiError(e) };
    }
    return { error: 'An unexpected error occurred while generating interest recommendations.' };
  }
}

export async function generateInterestRecommendations(
  interests: string,
  userId: string,
): Promise<{ error?: string; recommendations?: InterestRecommendation[] }> {
    if (!userId) {
        return { error: "User authentication is required." };
    }
  return generateInterestRecommendationsFlow(interests, userId);
}

// ── Day 30: Vector-Search-Powered AI Concierge ──

import { vectorSearch } from '@/services/server/vector/search';

export interface ConciergeResponse {
  answer: string;
  sources: Array<{ id: string; preview?: string; type?: string }>;
}

/**
 * AI Concierge that uses vector search to ground responses in local data.
 * Takes a natural language query, runs semantic search against businesses/events/posts,
 * then uses Genkit to synthesize a context-aware recommendation.
 *
 * Strictly limits AI context to local data to prevent hallucinations.
 */
export async function askConcierge(
  query: string,
  city?: string,
  latitude?: number,
  longitude?: number,
): Promise<{ error?: string; response?: ConciergeResponse }> {
  try {
    if (!query || query.trim().length < 3) {
      return { error: 'Please provide a more detailed question.' };
    }

    // 1. Vector search for relevant local context
    const searchResults = await vectorSearch(query, {
      city,
      latitude,
      longitude,
      radiusMiles: 10,
    }, 10);

    const localContext = searchResults.map(r => 
      `[${r.type || 'item'}] ${r.preview || r.firestoreId}`
    ).join('\n');

    // 2. Generate grounded response via Genkit
    const conciergePrompt = ai.definePrompt({
      name: 'conciergePrompt',
      model: GEMINI_FLASH_MODEL,
      output: {
        schema: z.object({
          answer: z.string().describe('A helpful, conversational answer to the user question, grounded in the local context provided.'),
        }),
      },
      prompt: `You are the Spotlight AI Concierge — a friendly, knowledgeable local guide.

The user is asking: "${query}"
${city ? `They are located in: ${city}` : ''}

Here is local context from nearby businesses, events, and tribe posts:
---
${localContext || 'No specific local data found for this query.'}
---

RULES:
1. ONLY recommend things that appear in the local context above.
2. If the local context doesn't contain relevant information, say so honestly and suggest the user try a different search.
3. Be concise, warm, and actionable.
4. Never invent businesses, events, or places that aren't in the context.
5. Keep your response under 200 words.`,
    });

    const { output } = await conciergePrompt({});

    if (!output) {
      return { error: 'The AI concierge could not generate a response.' };
    }

    return {
      response: {
        answer: output.answer,
        sources: searchResults.slice(0, 5).map(r => ({
          id: r.firestoreId,
          preview: r.preview,
          type: r.type,
        })),
      },
    };
  } catch (e) {
    if (e instanceof Error) {
      return { error: toUserFacingAiError(e) };
    }
    return { error: 'An unexpected error occurred.' };
  }
}


