import { z } from 'zod';

/**
 * Defines the different advertisement tiers available for business profiles.
 * Determines the visibility and placement of a business within the Spotlight Local app.
 */
export enum AdTier {
  /** Standard visibility without any premium boosts. */
  Standard = 'standard',
  /** Premium visibility, often prioritized in search results and pulses. */
  Premium = 'premium',
}

/**
 * Zod schema defining the core structure of an Establishment (Business or Place).
 * This structure is widely used across the application to represent places,
 * search results, and map locations.
 */
export const EstablishmentSchema = z.object({
  /** The unique internal identifier for the establishment (optional). */
  id: z.string().optional(),
  /** The name of the establishment. */
  name: z.string().describe('The name of the establishment.'),
  /** A brief description of the establishment. */
  description: z.string().describe('A brief description of the establishment.'),
  /** The average rating of the establishment (e.g., 4.5). */
  rating: z
    .number()
    .describe('The average rating of the establishment (e.g., 4.5).'),
  /** The full physical address of the establishment. */
  address: z.string().describe('The full address of the establishment.'),
  /** Raw text of reviews, typically used for AI summarization and analysis. */
  reviewData: z.string().optional().describe('Raw text of reviews for summarization.'),
  /** The distance to the establishment in miles from the user's location. */
  distance: z.number().describe('The distance to the establishment in miles.'),
  /** The geographic coordinates of the establishment (latitude and longitude). */
  location: z
    .object({
      latitude: z.number().optional(),
      longitude: z.number().optional(),
    })
    .describe('The geographic coordinates of the establishment.'),
  /** The unique identifier from the Google Places API. */
  placeId: z
    .string()
    .optional()
    .describe('The unique identifier from Google Places API.'),
  /** A list of URLs for photos associated with the establishment. */
  photoUrls: z
    .array(z.string())
    .optional()
    .describe('A list of URLs for photos of the establishment.'),
  /** The total number of user ratings the establishment has received. */
  userRatingsTotal: z
    .number()
    .optional()
    .describe('The total number of ratings for the establishment.'),
  /** The price level of the establishment, typically from 0 (free) to 4 (very expensive). */
  priceLevel: z
    .number()
    .optional()
    .nullable()
    .describe('The price level of the establishment, from 0 to 4.'),
  /** Indicates whether the establishment is a sponsored listing. */
  sponsored: z
    .boolean()
    .optional()
    .describe('Whether the establishment is a sponsored listing.'),
  /** Indicates whether the establishment has purchased the premium ad slot. */
  isPremium: z
    .boolean()
    .optional()
    .describe('Whether the establishment has purchased the premium ad slot.'),
  /** Timestamp indicating when the establishment was saved or bookmarked. */
  savedAt: z.any().optional(), // Can be a server timestamp
  /** URL or text representing the establishment's menu. */
  menu: z.string().optional(),
  /** Description of ongoing promotions at the establishment. */
  promotions: z.string().optional(),
  /** Special deals that occur towards the end of the business day. */
  endOfDayDeals: z.string().optional(),
  /** The ad tier level of the establishment (standard or premium). */
  adTier: z.enum(['standard', 'premium']).optional(),
  /** Indicates if the business currently has an active ad campaign. */
  adIsActive: z.boolean().optional(),
  /** List of keywords associated with the business for ad targeting. */
  adKeywords: z.array(z.string()).optional(),
  /** Indicates if the business is currently open. */
  isOpenNow: z.boolean().optional(),
  /** Human-readable text indicating the opening hours of the business. */
  openingHoursText: z.string().optional(),
});

/**
 * Type definition for an Establishment, inferred from EstablishmentSchema.
 */
export type Establishment = z.infer<typeof EstablishmentSchema>;

/**
 * Zod schema extending EstablishmentSchema to include AI reasoning.
 * Used when the AI concierge selects and justifies a particular establishment.
 */
export const AIResultSchema = EstablishmentSchema.extend({
  /** The unique identifier from the Google Places API. */
  placeId: z.string().describe('The unique identifier from Google Places API.'),
  /** The AI's explanation for why this establishment was selected as the best fit. */
  reason: z
    .string()
    .describe('The reason why this establishment was selected as the best.'),
});

/**
 * Type definition for an AIResult, inferred from AIResultSchema.
 */
export type AIResult = z.infer<typeof AIResultSchema>;

/**
 * Zod schema defining the input for the Search and Select Best Establishment AI function.
 */
export const SearchAndSelectBestEstablishmentInputSchema = z.object({
  /** The type of place to search for (e.g., "coffee", "museum"). */
  placeType: z
    .string()
    .min(1, 'Place type is required.')
    .describe('The type of place to search for (e.g., "coffee", "museum").'),
  /** The user's preferred maximum distance in miles. */
  distance: z
    .number()
    .describe("The user's preferred maximum distance in miles."),
  /** The user's location, which can be an address, coordinates, or IP address. */
  locationQuery: z
    .string()
    .min(1, 'Location is required.')
    .describe(
      "The user's location, which can be an address, coordinates, or IP address."
    ),
  /** The desired budget per person in dollars. */
  budget: z.number().optional().describe('The desired budget per person in dollars.'),
  /** The unique ID of the user to personalize results. */
  userId: z.string().optional().describe('The unique ID of the user to personalize results.'),
  /** A natural language description of the user's preferences. */
  preferences: z
    .string()
    .optional()
    .describe(
      "A natural language description of the user's preferences (e.g., 'a quiet place to read', 'a lively spot for a date')."
    ),
  /** If true, the AI should explicitly ignore normal preferences and suggest a wildcard or surprising high-quality spot. */
  isSurpriseMe: z
    .boolean()
    .optional()
    .describe("If true, the AI should explicitly ignore normal preferences and suggest a wildcard or surprising high-quality spot.")
});

/**
 * Type definition for the input to the Search and Select Best Establishment AI function.
 */
export type SearchAndSelectBestEstablishmentInput = z.infer<
  typeof SearchAndSelectBestEstablishmentInputSchema
>;

/**
 * Interface for the result of the Search and Select Best Establishment AI function.
 */
export interface SearchAndSelectBestEstablishmentResult {
  /** The single best result chosen by the AI. */
  bestResult: AIResult | null;
  /** Other candidate results that were considered but not chosen as the best. */
  otherResults: Establishment[];
}

