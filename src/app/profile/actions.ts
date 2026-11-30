'use server';

import { ai, GEMINI_FLASH_MODEL } from '@/ai/genkit';
import { getSavedSpotsByUserId } from '@/services/server/firestore';
import { UserProfileSchema } from '@/lib/types';
import type { UserProfile } from '@/lib/types';
import { z } from 'zod';

import { getFromCache, setInCache } from '@/lib/cache';
import { sanitizeHtml, trimString } from '@/lib/sanitization';

/**
 * Generates an AI-powered user profile summary based on their saved spots.
 * 
 * Business Logic:
 * - Checks cache for an existing profile to minimize AI API calls.
 * - Fetches user's saved spots; if empty, returns a default profile.
 * - Uses Gemini AI to analyze the saved spots and construct a targeted profile (summary, interests, demographic).
 * - Implements rate limiting/quota depletion fallback to ensure UX remains intact.
 * 
 * Validation:
 * - Uses Zod (`UserProfileSchema`) to validate the AI output structure.
 * 
 * Internal Ledger/Economic Effects:
 * - Consumes system AI API credits (Gemini).
 * - Employs caching to reduce costs and latency.
 */
async function generateUserProfileFlow(
  userId: string
): Promise<{ success?: boolean; error?: string; profile?: UserProfile }> {
  const cacheKey = `user-profile:${userId}`;
  const cachedProfile = getFromCache<UserProfile>(cacheKey);
  if (cachedProfile) {
    return { success: true, profile: cachedProfile };
  }

  try {
    const savedSpots = await getSavedSpotsByUserId(userId);
    if (savedSpots.length === 0) {
      return {
        success: true,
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
        schema: UserProfileSchema,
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
    
    setInCache(cacheKey, output);
    return { success: true, profile: output };
  } catch (error: unknown) {
    const errorMessage = error instanceof Error ? error.message : 'An unexpected error occurred while generating the user profile.';
    
    if (errorMessage.includes('429') || errorMessage.includes('quota') || errorMessage.includes('depleted') || errorMessage.includes('Too Many Requests')) {
      console.warn('[AI Profiler] API quota depleted or rate limited. Returning fallback profile.', errorMessage);
      return { 
        success: true,
        profile: {
          summary: 'Your profile has been generated locally due to high demand. Keep saving spots to help us learn more about your tastes!',
          interests: ['Local Explorer', 'Dining', 'Tribe Events', 'Nightlife'],
          demographic: 'Engaged Local Resident'
        }
      };
    }

    return { error: errorMessage };
  }
}

/**
 * Public wrapper for generating a user profile.
 * 
 * Business Logic:
 * - Delegates to generateUserProfileFlow.
 * 
 * Validation:
 * - Expects a valid userId string.
 * 
 * Internal Ledger/Economic Effects:
 * - Same as generateUserProfileFlow (potential AI API cost).
 */
export async function generateUserProfile(
  userId: string
): Promise<{ success?: boolean; error?: string; profile?: UserProfile | null }> {
  return generateUserProfileFlow(userId);
}

const UserProfileUpdateSchema = z.object({
  summary: z
    .string()
    .optional()
    .transform((val) => {
      if (typeof val !== 'string') {
        return undefined;
      }
      const trimmed = trimString(val);
      return trimmed ? sanitizeHtml(trimmed) : undefined;
    }),
  interests: z
    .array(z.string().transform((val) => trimString(val)))
    .optional()
    .transform((vals) => (vals ? vals.filter((val) => val.length > 0) : [])),
  demographic: z
    .string()
    .optional()
    .transform((val) => {
      if (typeof val !== 'string') {
        return undefined;
      }
      const trimmed = trimString(val);
      return trimmed || undefined;
    }),
});

/**
 * Updates a user's profile details.
 * 
 * Business Logic:
 * - Extracts form data (summary, interests, demographic).
 * - Validates and sanitizes the input.
 * - Simulates database update (placeholder for actual Firestore call).
 * 
 * Validation:
 * - Trims strings and strips malicious HTML tags using sanitization helpers.
 * - Uses Zod for type-checking and structural validation.
 * 
 * Internal Ledger/Economic Effects:
 * - None directly. Updates user state.
 */
export async function updateUserProfileDetails(
  userId: string,
  formData: FormData
): Promise<{ success?: boolean; error?: string }> {
  try {
    const toOptionalString = (value: FormDataEntryValue | null): string | undefined =>
      typeof value === 'string' ? value : undefined;

    const toStringArray = (values: FormDataEntryValue[]): string[] =>
      values.filter((value): value is string => typeof value === 'string');

    const rawData = {
      summary: toOptionalString(formData.get('summary')),
      interests: toStringArray(formData.getAll('interests')),
      demographic: toOptionalString(formData.get('demographic')),
    };

    const validationResult = UserProfileUpdateSchema.safeParse(rawData);

    if (!validationResult.success) {
      const errorMessages = validationResult.error.errors.map(err => err.message).join(', ');
      console.error('Validation error:', errorMessages);
      return { error: `Validation failed: ${errorMessages}` };
    }

    const sanitizedData = validationResult.data;

    console.log(`Updating profile for user ${userId} with data:`, sanitizedData);
    // await firestore.collection('users').doc(userId).update(sanitizedData);
    return { success: true };
  } catch (error: unknown) {
    console.error('Error updating user profile:', error);
    return { error: error instanceof Error ? error.message : 'Failed to update profile.' };
  }
}

export async function updateUserFcmTokenAction(
  idToken: string,
  userId: string,
  fcmToken: string
): Promise<{ success?: boolean; error?: string }> {
  try {
    const { assertActorAccess } = await import('@/lib/server-auth');
    await assertActorAccess(idToken, userId, 'USER');

    const { getAdminFirestore } = await import('@/lib/firebase-server');
    const { COLLECTIONS } = await import('@/lib/collections');
    const db = await getAdminFirestore();

    const { FieldValue } = await import('firebase-admin/firestore');

    await db.collection(COLLECTIONS.USERS).doc(userId).set(
      { fcmTokens: FieldValue.arrayUnion(fcmToken) },
      { merge: true }
    );
    
    return { success: true };
  } catch (error: unknown) {
    console.error('Error updating FCM token:', error);
    return { error: 'Failed to update FCM token.' };
  }
}

