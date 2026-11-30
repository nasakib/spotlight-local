
'use server';

import type { DailyPlan, DailyPlanInput } from '@/lib/types';
import { getSavedSpotsByUserId, addPublicPlan } from '@/services/server/firestore';
import * as ics from 'ics';
import { z } from 'zod';
import type { User } from 'firebase/auth';
import { ai, GEMINI_2_FLASH_MODEL, GEMINI_FLASH_MODEL } from '@/ai/genkit';
import { DailyPlanSchema, DailyPlanInputSchema } from '@/lib/types';
import { searchGoogleMaps } from '@/services/google-maps';
import { getWeather } from '@/services/weather';
import { recordKey } from './idempotency';
import { authedAction } from '@/lib/authed-action';


async function generateDailyPlanFlow(
  input: DailyPlanInput
): Promise<{ error?: string; plan?: DailyPlan }> {
  try {
    const parsedInput = DailyPlanInputSchema.safeParse(input);
    if (!parsedInput.success) {
      throw new Error(`Invalid input: ${parsedInput.error.message}`);
    }

    const { userId, location, interests, timeOfDay, budget } = parsedInput.data;

    // Enforce authentication
    if (!userId) {
      throw new Error("User authentication is required to generate a plan.");
    }

    const [savedSpots, weatherData, searchResults] = await Promise.all([
      getSavedSpotsByUserId(userId),
      getWeather(location),
      searchGoogleMaps({ placeType: interests, locationQuery: location, distance: 10 })
    ]);

    const weatherForFlow = weatherData
      ? {
          forecast: weatherData.description,
          temperature: String(weatherData.temperature),
        }
      : undefined;

    const userProfile = {
      summary:
        savedSpots.length > 0
          ? `This user has shown interest in places like ${savedSpots
              .slice(0, 3)
              .map((s) => s.name)
              .join(', ')}.`
          : 'This is a new user with no saved spots yet.',
      interests:
        savedSpots.length > 0
          ? [...new Set(savedSpots.flatMap((s) => s.name.split(' & ')))]
          : [],
    };

    const dailyPlanPrompt = ai.definePrompt({
      name: 'dailyPlanPrompt',
      model: GEMINI_FLASH_MODEL,
      output: { schema: DailyPlanSchema },
      prompt: `
          You are a hyper-personalized AI trip planner. Your goal is to create a perfect, detailed, and actionable daily plan for a user based on their specific requests and, most importantly, their profile. Your output must be a single JSON object conforming to the DailyPlan schema.

          **User's Request:**
          - Location: {{location}}
          - Interests for the Day: "{{interests}}"
          - Time of Day: {{timeOfDay}}
          {{#if budget}}
          - Budget: Around $\{{budget}} per person
          {{/if}}
          
          **User's Profile (This is the most important information):**
          {{{userProfileJSON}}}

          **Contextual Information (for your reference, do not include in output):**
          {{#if weather}}
          - Current Weather: \{{weather.temperature}}°F, \{{weather.forecast}}
          {{/if}}

          **Potential Venues (JSON format):**
          ---
          {{{venuesJSON}}}
          ---

          **Your Task:**
          1. **Deeply Analyze the User:** Don't just look at the daily interests; synthesize them with the user's core profile. If their profile says they love "quiet bookstores" and they ask for "coffee," suggest a coffee shop inside a bookstore.
          2. **Use Potential Venues:** Select real, interesting places from the 'Potential Venues' list that match your creative ideas and budget.
          3. **Create the Plan:** Structure the output as a 'DailyPlan' JSON object. It must include:
            - A catchy 'title' for the day.
            - A 'summary' of the day's vibe.
            - An array of 'activities', each with a 'time', a 'description', and an optional 'establishment' name.
          4. **Be Specific About Price:** If the user specifies a budget and you find an establishment with menu data, you **must** include specific items and their prices in the activity description to show how it fits the budget. For example: "Lunch at The Daily Grind. Grab their Turkey Club ($14) and an Iced Latte ($5), which fits well within your budget."
          5. **Be Creative:** Go beyond generic suggestions. Find hidden gems. Create a narrative for the day.
          
          You must only return a single JSON object that conforms to the DailyPlan schema and nothing else. Do not wrap it in markdown.
        `,
    });

    const { output } = await dailyPlanPrompt({
      location,
      interests,
      timeOfDay,
      budget,
      userProfileJSON: JSON.stringify(userProfile, null, 2),
      weather: weatherForFlow,
      venuesJSON: JSON.stringify(searchResults, null, 2),
    });
    
    if (!output) {
      throw new Error("The AI failed to generate a plan.");
    }

    return { plan: output };

  } catch (e: unknown) {
    const errorMessage = e instanceof Error ? e.message : 'An unexpected error occurred while generating the daily plan.';
    return { error: errorMessage };
  }
}

export async function generateDailyPlan(
  input: DailyPlanInput,
  options?: { idempotencyKey?: string }
): Promise<{ error?: string; plan?: DailyPlan }> {
  if (options?.idempotencyKey) {
    const isFirst = recordKey(options.idempotencyKey);
    if (!isFirst) {
      return { error: 'Duplicate planner request ignored.' };
    }
  }
  return generateDailyPlanFlow(input);
}

export async function getPrefillData(
  userId: string
): Promise<{ location: string }> {
  const spots = await getSavedSpotsByUserId(userId);
  if (spots.length > 0 && spots[0].address) {
    const addressParts = spots[0].address.split(',');
    const cityState =
      addressParts.length > 2
        ? `${addressParts[addressParts.length - 2]}, ${
            addressParts[addressParts.length - 1]
          }`.trim()
        : spots[0].address;
    return { location: cityState };
  }
  return { location: '' };
}

function parseTime(timeStr: string): [number, number] {
  const now = new Date();
  let hours = now.getHours();
  let minutes = 0;

  const timeMatch = timeStr.match(/(\d{1,2}):(\d{2})\s*(AM|PM)?/i);
  if (timeMatch) {
    hours = parseInt(timeMatch[1], 10);
    minutes = parseInt(timeMatch[2], 10);
    const period = timeMatch[3];
    if (period?.toUpperCase() === 'PM' && hours < 12) {
      hours += 12;
    }
    if (period?.toUpperCase() === 'AM' && hours === 12) {
      hours = 0;
    }
  } else if (timeStr.toLowerCase().includes('morning')) {
    hours = 9;
  } else if (timeStr.toLowerCase().includes('afternoon')) {
    hours = 14;
  } else if (timeStr.toLowerCase().includes('evening')) {
    hours = 19;
  }

  return [hours, minutes];
}

const IcsPlanSchema = z.object({
  title: z.string(),
  activities: z.array(z.object({
    time: z.string(),
    description: z.string(),
    establishment: z.string().optional(),
  })),
  summary: z.string(),
});

const DailyPlanActivitySchema = z.object({
  time: z.string(),
  description: z.string(),
  establishment: z.string().optional(),
});

const DailyPlanActivitiesSchema = z.array(DailyPlanActivitySchema).min(1).max(24);

function sortActivitiesChronologically(
  activities: z.infer<typeof DailyPlanActivitiesSchema>
): z.infer<typeof DailyPlanActivitiesSchema> {
  return [...activities].sort((left, right) => {
    const [leftHour, leftMinute] = parseTime(left.time);
    const [rightHour, rightMinute] = parseTime(right.time);
    return leftHour * 60 + leftMinute - (rightHour * 60 + rightMinute);
  });
}

export async function createCalendarEvent(
  plan: DailyPlan
): Promise<{ error?: string; event?: string }> {
  try {
    const validatedPlan = IcsPlanSchema.parse(plan);

    const events: ics.EventAttributes[] = validatedPlan.activities.map(
      (activity) => {
        const now = new Date();
        const [startHour, startMinute] = parseTime(activity.time);

        const startDate = new Date(
          now.getFullYear(),
          now.getMonth(),
          now.getDate(),
          startHour,
          startMinute
        );

        const endDate = new Date(startDate.getTime() + 60 * 60 * 1000);

        return {
          title: activity.description,
          start: [
            startDate.getFullYear(),
            startDate.getMonth() + 1,
            startDate.getDate(),
            startDate.getHours(),
            startDate.getMinutes(),
          ] as ics.DateArray,
          end: [
            endDate.getFullYear(),
            endDate.getMonth() + 1,
            endDate.getDate(),
            endDate.getHours(),
            endDate.getMinutes(),
          ] as ics.DateArray,
          description: `Part of your "${validatedPlan.title}" plan.`,
          location: activity.establishment || '',
        };
      }
    );

    const { error, value } = ics.createEvents(events);

    if (error) {
      throw error;
    }

    return { event: value ?? undefined };
  } catch (err: unknown) {
    if (err instanceof z.ZodError) {
      return { error: 'Invalid plan data provided.' };
    }
    return { error: 'Failed to create calendar event.' };
  }
}

export const optimizePlanRouteAction = authedAction(
  async (
    _userId: string,
    planActivities: z.infer<typeof DailyPlanActivitiesSchema>
  ): Promise<{ activities?: z.infer<typeof DailyPlanActivitiesSchema>; error?: string }> => {
    let validatedActivities: z.infer<typeof DailyPlanActivitiesSchema>;

    try {
      validatedActivities = DailyPlanActivitiesSchema.parse(planActivities);
    } catch (error) {
      return {
        error: error instanceof z.ZodError
          ? error.errors.map((issue) => issue.message).join(', ')
          : 'Invalid plan activities provided.',
      };
    }

    if (validatedActivities.length < 2) {
      return { activities: validatedActivities };
    }

    const fallbackActivities = sortActivitiesChronologically(validatedActivities);

    try {
      const response = await ai.generate({
        model: GEMINI_2_FLASH_MODEL,
        output: { schema: DailyPlanActivitiesSchema },
        prompt: `You are Spotlight Local's route optimizer. Reorder the provided daily plan activities to minimize backtracking, keep the day chronologically realistic, and preserve the same activities without inventing new ones.

Rules:
- Return the exact same number of activities.
- Keep each activity's description faithful to the input.
- Prefer chronological flow and realistic business-hour sequencing.
- If two activities are ambiguous, prefer the order that reduces likely travel time.
- Return only JSON that matches the schema.

Activities:
${JSON.stringify(validatedActivities, null, 2)}`,
      });

      if (!response.output) {
        return { activities: fallbackActivities };
      }

      return {
        activities: DailyPlanActivitiesSchema.parse(response.output),
      };
    } catch (error) {
      console.error('[Planner] Route optimization fell back to chronological sorting:', error);
      return { activities: fallbackActivities };
    }
  }
);

const ProposePlanSchema = z.object({
  plan: IcsPlanSchema,
  user: z.custom<User>(),
  publicTitle: z.string().min(5, 'Title must be at least 5 characters.'),
  maxAttendees: z
    .number()
    .min(2, 'Must allow at least 2 attendees.')
    .max(50, 'Cannot exceed 50 attendees.'),
});

export async function proposePublicPlanAction(
  values: z.infer<typeof ProposePlanSchema>,
  options?: { idempotencyKey?: string }
): Promise<{ error?: string; planId?: string }> {
  if (options?.idempotencyKey) {
    const isFirst = recordKey(options.idempotencyKey);
    if (!isFirst) {
      return { error: 'Duplicate proposal ignored.' };
    }
  }
  const validated = ProposePlanSchema.safeParse(values);
  if (!validated.success) {
    return { error: validated.error.errors.map((e) => e.message).join(', ') };
  }

  const { plan, user, publicTitle, maxAttendees } = validated.data;

  try {
    const planId = await addPublicPlan({
      ...plan,
      publicTitle,
      proposer: {
        userId: user.uid,
        userName: user.displayName || 'Anonymous',
        userPhotoURL: user.photoURL,
      },
      maxAttendees,
    });
    return { planId };
  } catch (err: unknown) {
    return { error: err instanceof Error ? err.message : 'An unknown error occurred.' };
  }
}

