import { z } from 'zod';

/**
 * Zod schema defining the input for generating a daily plan via AI.
 */
export const DailyPlanInputSchema = z.object({
  /** The location around which to center the plan. */
  location: z.string().min(1, "Location is required."),
  /** The specific interests the plan should cater to. */
  interests: z.string().min(1, "Interests are required."),
  /** The specific time of day for the plan (e.g., "morning", "afternoon"). */
  timeOfDay: z.string(),
  /** The ID of the user requesting the plan. */
  userId: z.string().min(1, "User authentication is required."),
  /** The maximum desired budget per person. */
  budget: z.number().optional().describe('The desired budget per person in dollars.'),
});

/**
 * Type definition for the input to generate a daily plan.
 */
export type DailyPlanInput = z.infer<typeof DailyPlanInputSchema>;

/**
 * Zod schema defining the structure of an AI-generated daily plan.
 */
export const DailyPlanSchema = z.object({
  /** A catchy title for the daily plan. */
  title: z.string().describe('A catchy title for the daily plan.'),
  /** A list of activities scheduled for the day. */
  activities: z
    .array(
      z.object({
        /** Suggested time for the activity. */
        time: z
          .string()
          .describe("Suggested time for the activity (e.g., 'Morning', '1:00 PM')."),
        /** A detailed description of the activity. */
        description: z
          .string()
          .describe('A detailed description of the activity.'),
        /** The name of a specific establishment, if applicable. */
        establishment: z
          .string()
          .optional()
          .describe('The name of a specific establishment, if applicable.'),
      })
    )
    .describe('A list of activities for the day.'),
  /** A brief summary of the entire day\'s plan. */
  summary: z.string().describe("A brief summary of the day's plan."),
});

/**
 * Type definition for a DailyPlan.
 */
export type DailyPlan = z.infer<typeof DailyPlanSchema>;

/**
 * Zod schema defining a participant in a public/group plan.
 */
export const PublicPlanParticipantSchema = z.object({
  /** The user ID of the participant. */
  userId: z.string(),
  /** The name of the participant. */
  userName: z.string(),
  /** The photo URL of the participant. */
  userPhotoURL: z.string().nullable(),
});

/**
 * Type definition for a PublicPlanParticipant.
 */
export type PublicPlanParticipant = z.infer<typeof PublicPlanParticipantSchema>;

/**
 * Zod schema extending DailyPlanSchema for plans that are shared publicly or within a group.
 */
export const PublicPlanSchema = DailyPlanSchema.extend({
  /** The unique ID of the public plan. */
  id: z.string(),
  /** A public-facing title for the plan. */
  publicTitle: z.string(),
  /** The user who proposed/created the plan. */
  proposer: PublicPlanParticipantSchema,
  /** A list of users participating in the plan. */
  participants: z.array(PublicPlanParticipantSchema),
  /** The maximum number of attendees allowed for the plan. */
  maxAttendees: z.number(),
  /** Indicates whether the plan is currently sponsored. */
  isSponsored: z.boolean().optional(),
  /** Timestamp indicating when the public plan was created. */
  createdAt: z.any().optional(),
});

/**
 * Type definition for a PublicPlan.
 */
export type PublicPlan = z.infer<typeof PublicPlanSchema>;

/**
 * Zod schema defining a view of a public plan.
 */
export const PlanViewSchema = z.object({
  /** The unique ID of the view record. */
  id: z.string(),
  /** The ID of the plan that was viewed. */
  planId: z.string(),
  /** The user ID if authenticated, or a generic identifier if anonymous. */
  viewerId: z.string(),
  /** Indicates if the user was anonymous. */
  isAnonymous: z.boolean(),
  /** The user's name if authenticated. */
  userName: z.string().optional(),
  /** The user's photo URL if authenticated. */
  userPhotoURL: z.string().nullable().optional(),
  /** Approximate latitude for anonymous users. */
  latitude: z.number().optional(),
  /** Approximate longitude for anonymous users. */
  longitude: z.number().optional(),
  /** Approximate distance from the proposer in miles. */
  approxDistanceMiles: z.number().optional(),
  /** Timestamp indicating when the plan was viewed. */
  viewedAt: z.any().optional(),
});

/**
 * Type definition for a PlanView.
 */
export type PlanView = z.infer<typeof PlanViewSchema>;

/**
 * Zod schema defining the input for generating a group plan via AI.
 */
export const GroupPlanInputSchema = z.object({
  /** The location around which to center the group plan. */
  location: z.string().min(1, 'Location is required.'),
  /** The combined interests the group plan should cater to. */
  interests: z.string().min(1, 'Interests are required.'),
  /** The specific time of day for the plan. */
  timeOfDay: z.string(),
  /** A list of user IDs participating in the group plan. */
  userIds: z.array(z.string()).min(1, 'At least one user must be in the group.'),
  /** The maximum desired budget per person. */
  budget: z.number().optional().describe('The desired budget per person in dollars.'),
});

/**
 * Type definition for the input to generate a group plan.
 */
export type GroupPlanInput = z.infer<typeof GroupPlanInputSchema>;

// =================================================================
// CONDITIONAL PLANNER TYPES
// =================================================================

/**
 * Zod schema defining the input for creating a conditional plan (e.g., "if it rains, let's do X").
 */
export const CreateConditionalPlanInputSchema = z.object({
  /** The ID of the user creating the plan. */
  userId: z.string(),
  /** The location around which to center the plan ideas. */
  location: z.string().min(1, 'Location is required.'),
  /** A description of the ideal plan and conditions. */
  planDescription: z.string().min(1, 'Please describe your ideal plan.'),
  /** Optional weather condition clause (e.g., 'rain', 'snow'). */
  weather: z.string().optional(),
  /** Optional specific temperature condition clause. */
  temperature: z.number().optional(),
  /** Optional specific occasion (e.g., 'anniversary', 'birthday'). */
  occasion: z.string().optional(),
  /** The maximum desired budget per person. */
  budget: z.number().optional().describe('The desired budget per person in dollars.'),
});

/**
 * Type definition for the input to create a conditional plan.
 */
export type CreateConditionalPlanInput = z.infer<
  typeof CreateConditionalPlanInputSchema
>;

/**
 * Zod schema defining a single generated plan idea from the conditional planner.
 */
export const PlanIdeaSchema = z.object({
  /** A catchy title for the plan idea. */
  title: z.string().describe('A catchy title for the plan idea.'),
  /** A short, appealing description of the plan. */
  description: z.string().describe('A short, appealing description.'),
  /** A list of 2-3 sample activities included in this plan idea. */
  activities: z
    .array(z.string())
    .describe('A list of 2-3 sample activities for this plan idea.'),
  /** A suggested date or optimal time frame based on the provided conditions. */
  suggestedDate: z
    .string()
    .optional()
    .describe(
      'A suggested date or time frame (e.g., "Next rainy weekend", "First snowfall", "A warm evening in July") for the plan based on the conditions.'
    ),
});

/**
 * Type definition for a PlanIdea.
 */
export type PlanIdea = z.infer<typeof PlanIdeaSchema>;

/**
 * Zod schema defining the output of the conditional planner, containing multiple plan ideas.
 */
export const PlanIdeasOutputSchema = z.object({
  /** A list of exactly 3 distinct plan ideas. */
  planIdeas: z
    .array(PlanIdeaSchema)
    .min(3, "Must generate at least 3 ideas.")
    .max(3, "Must generate no more than 3 ideas.")
    .describe('A list of 3 distinct plan ideas.'),
});

/**
 * Type definition for the output of the conditional planner AI function.
 */
export type PlanIdeasOutput = z.infer<typeof PlanIdeasOutputSchema>;

/**
 * Zod schema defining the specific conditions attached to a saved conditional plan.
 */
export const SavedPlanConditionsSchema = z.object({
  /** The location required for the plan. */
  location: z.string(),
  /** The weather required for the plan. */
  weather: z.string().optional(),
  /** The temperature required for the plan. */
  temperature: z.number().optional(),
  /** The occasion for the plan. */
  occasion: z.string().optional(),
  /** The budget limit for the plan. */
  budget: z.number().optional(),
});

/**
 * Type definition for SavedPlanConditions.
 */
export type SavedPlanConditions = z.infer<typeof SavedPlanConditionsSchema>;

/**
 * Zod schema extending PlanIdeaSchema to represent a conditionally saved plan stored in the database.
 */
export const SavedPlanSchema = PlanIdeaSchema.extend({
  /** The unique ID of the saved plan. */
  id: z.string(),
  /** The ID of the user who saved the plan. */
  userId: z.string(),
  /** Timestamp indicating when the plan was saved. */
  createdAt: z.any(),
  /** The specific environmental or circumstantial conditions tied to the plan. */
  conditions: SavedPlanConditionsSchema,
});

/**
 * Type definition for a SavedPlan.
 */
export type SavedPlan = z.infer<typeof SavedPlanSchema>;

