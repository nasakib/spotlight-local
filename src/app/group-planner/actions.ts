
'use server';

import { searchUsersByName, getUserProfilesFromDb, getSavedSpotsByUserId } from '@/services/server/firestore';
import { FirebaseUser, DailyPlan, UserProfile, GroupPlanInput, GroupPlanInputSchema, DailyPlanSchema } from '@/lib/types';
import { z } from 'zod';
import { ai, GEMINI_FLASH_MODEL } from '@/ai/genkit';
import { searchGoogleMaps } from '@/services/google-maps';

async function generateGroupPlanFlow(
  input: GroupPlanInput
): Promise<{ error?: string; plan?: DailyPlan }> {
  try {
    const validatedInput = GroupPlanInputSchema.parse(input);
    const { userIds, location, interests } = validatedInput;

    const [profiles, searchResults] = await Promise.all([
        getUserProfiles(userIds),
        searchGoogleMaps({ placeType: interests, locationQuery: location, distance: 10 })
    ]);
    
    const groupProfilesText = profiles
      .map(
        (p) =>
          `User: ${p.displayName}\nInterests: ${p.interests.join(
            ', '
          )}\nSummary: ${p.summary}`
      )
      .join('\n\n');

    const groupPlanPrompt = ai.definePrompt({
      name: 'groupPlanPrompt',
      model: GEMINI_FLASH_MODEL,
      output: { schema: DailyPlanSchema },
      prompt: `You are an expert group activity planner. Create a cohesive daily plan for a group with diverse interests.

        Location: {{location}}
        Time of Day: {{timeOfDay}}
        Group Interests: {{interests}}
        {{#if budget}}
        Budget: Around $\{{budget}} per person
        {{/if}}

        Group Member Profiles (based on their saved spots):
        ---
        {{{groupProfilesText}}}
        ---
        
        Potential Venues (JSON):
        ---
        {{{venuesJSON}}}
        ---

        Your task:
        1.  Synthesize all profiles and interests to find common ground.
        2.  Select real establishments from the 'Potential Venues' list that fit the group's vibe and budget.
        3.  Create a 'DailyPlan' with a title, a summary, and a sequence of activities. Each activity needs a time, description, and optional establishment name that respects the budget.
        4.  **Be Specific About Price:** If the group specifies a budget and you find an establishment with menu data, you **must** include specific items and their prices in the activity description to show how it fits the budget. For example: "Lunch at The Daily Grind. Grab their Turkey Club ($14) and an Iced Latte ($5), which fits well within the budget."
        `,
    });

    const { output } = await groupPlanPrompt({
      ...validatedInput,
      groupProfilesText,
      venuesJSON: JSON.stringify(searchResults, null, 2),
    });

    if (!output) {
      throw new Error('Failed to generate a plan from the AI.');
    }
    return { plan: output };
  } catch (e: unknown) {
    const errorMessage =
      e instanceof Error ? e.message :
      'An unexpected error occurred while generating the group plan.';

    if (e instanceof z.ZodError) {
      return {
        error: `Invalid input: ${e.errors.map((err) => err.message).join(', ')}`,
      };
    }
    return { error: errorMessage };
  }
}

async function generateUserProfileFlow(
  userId: string
): Promise<{ error?: string; profile?: UserProfile }> {
  try {
    const savedSpots = await getSavedSpotsByUserId(userId);
    if (savedSpots.length === 0) {
      return {
        profile: {
          summary:
            'Not enough data to generate a profile. Start saving spots to build your profile!',
          interests: [],
          demographic: 'Unknown',
        }
      };
    }
    const savedSpotsText = savedSpots.map((spot) => spot.name).join(', ');

    const generateUserProfilePrompt = ai.definePrompt({
      name: 'generateUserProfilePrompt',
      model: GEMINI_FLASH_MODEL,
      input: {
        schema: z.object({ savedSpotsText: z.string() }),
      },
      output: {
        schema: z.object({
            summary: z.string(),
            interests: z.array(z.string()),
            demographic: z.string(),
        }),
      },
      prompt: `Based on this list of saved spots, generate a user profile for ad targeting.
          
          Saved Spots: {{savedSpotsText}}

          Generate a concise summary of the user's likely preferences, a list of key interests (like "artisan coffee", "live music", "bookstores"), and a suggested demographic profile (e.g., "Young professional, interested in arts and culture").`,
    });

    const { output } = await generateUserProfilePrompt({
      savedSpotsText,
    });
    
    if (!output) {
        throw new Error("The AI failed to generate a user profile.");
    }
    
    return { profile: output };
  } catch (error: unknown) {
    const errorMessage = error instanceof Error ? error.message : 'An unexpected error occurred while generating the user profile.';
    return { error: errorMessage };
  }
}

export async function searchUsers(query: string): Promise<FirebaseUser[]> {
  try {
    if (query.length < 2) return [];
    return await searchUsersByName(query);
  } catch {
    return [];
  }
}

export async function getUserProfiles(
  userIds: string[]
): Promise<(UserProfile & { displayName: string })[]> {
  const userDocs = await getUserProfilesFromDb(userIds);
  
  const profiles = await Promise.all(
    userDocs.map(async (userDoc) => {
      // We are now expecting an object with either 'profile' or 'error'.
      const { profile, error } = await generateUserProfileFlow(userDoc.uid);
      
      if (error) {
        // Return a fallback profile so the group plan can still be generated.
        return {
          summary: 'User profile could not be generated.',
          interests: [],
          demographic: 'Unknown',
          displayName: userDoc.displayName || 'Anonymous',
        };
      }
      
      if (profile) {
        return {
          ...profile,
          displayName: userDoc.displayName || 'Anonymous',
        };
      }
      return null;
    })
  );
  return profiles.filter(
    (p): p is UserProfile & { displayName: string } => p !== null
  );
}


export async function generateGroupPlanAction(
  input: GroupPlanInput
): Promise<{ error?: string; plan?: DailyPlan }> {
  return generateGroupPlanFlow(input);
}

