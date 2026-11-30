import {z} from 'zod';

export const searchAndSummarizeInputSchema = z.object({
  placeType: z.string().describe('The type of place to search for (e.g., "coffee", "museum").'),
  locationQuery: z.string().describe("The user's location, which can be an address, coordinates, or IP address."),
  distance: z.number().describe("The user's preferred maximum distance in miles."),
});

export const SummarizeReviewsOutputSchema = z.object({
    summary: z.string().describe("A concise, engaging, and helpful summary of the provided reviews. It should capture the overall sentiment and key aspects mentioned by reviewers.")
});

