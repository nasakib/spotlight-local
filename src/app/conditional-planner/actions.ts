
'use server';

import { ai, GEMINI_FLASH_MODEL } from '@/ai/genkit';
import { addSavedPlan } from '@/services/server/firestore';
import type {
  CreateConditionalPlanInput,
  PlanIdeasOutput,
  PlanIdea,
  SavedPlanConditions,
} from '@/lib/types';
import {
  CreateConditionalPlanInputSchema,
  PlanIdeasOutputSchema,
  PlanIdeaSchema,
  SavedPlanConditionsSchema,
} from '@/lib/types';
import { z } from 'zod';

const CreateConditionalPlan_Ideas_InputSchema =
  CreateConditionalPlanInputSchema.omit({ userId: true });

const createPlanIdeasPrompt = ai.definePrompt({
  name: 'createPlanIdeasPrompt',
  model: GEMINI_FLASH_MODEL,
  input: {
    schema: CreateConditionalPlan_Ideas_InputSchema,
  },
  output: {
    schema: PlanIdeasOutputSchema,
  },
  prompt: `
    You are a creative event planner. A user wants three distinct ideas for a plan that is contingent on certain conditions.

    User's Ideal Plan Description: "{{planDescription}}"
    Location: {{location}}
    {{#if budget}}
    Budget: Around $ {{budget}} per person
    {{/if}}

    Conditions:
    - Weather: {{weather}}
    - Temperature: ~{{temperature}}'F
    - Occasion: {{occasion}}
    
    Based on this, generate 3 creative and distinct "plan ideas". Each idea should have:
    1. A catchy 'title'.
    2. A short 'description' of the vibe.
    3. A list of 2-3 sample 'activities' that respect the provided budget.
    4. A 'suggestedDate' if the conditions make one obvious (e.g., "Next rainy Saturday", "First snowfall", "A warm evening in July").

    You must only return the fields defined in the output schema and nothing else.
    Return the response as a JSON object with a "planIdeas" array.
  `,
});

async function createPlanIdeasFlow(
  input: CreateConditionalPlanInput
): Promise<{ error?: string; output?: PlanIdeasOutput }> {
  try {
    const validatedInput = CreateConditionalPlan_Ideas_InputSchema.parse(input);
    
    // Send an empty string for weather if 'any' is selected.
    const flowInput = {
      ...validatedInput,
      weather: validatedInput.weather === 'any' ? '' : validatedInput.weather,
    };

    const { output } = await createPlanIdeasPrompt(flowInput);

    if (!output) {
      throw new Error('Failed to generate plan ideas.');
    }

    return { output };
  } catch (e) {
    if (e instanceof z.ZodError) {
      return {
        error: `Invalid input: ${e.errors.map((err) => err.message).join(', ')}`,
      };
    }
    if (e instanceof Error) {
        return { error: e.message };
    }
    return { error: 'An unexpected error occurred while creating plan ideas.' };
  }
}

export async function createPlanIdeasAction(
  input: CreateConditionalPlanInput
): Promise<{ error?: string; output?: PlanIdeasOutput }> {
  const validatedInput = CreateConditionalPlanInputSchema.safeParse(input);
  if (!validatedInput.success) {
      return { error: `Invalid input: ${validatedInput.error.errors.map(e => e.message).join(', ')}` };
  }
  const result = await createPlanIdeasFlow(validatedInput.data);
  return JSON.parse(JSON.stringify(result));
}

const SavePlanActionSchema = z.object({
  userId: z.string().min(1),
  plan: PlanIdeaSchema,
  conditions: SavedPlanConditionsSchema,
});

export async function savePlanAction(
  userId: string,
  plan: PlanIdea,
  conditions: SavedPlanConditions
): Promise<{ error?: string; planId?: string }> {
  try {
    const validatedInput = SavePlanActionSchema.parse({
      userId,
      plan,
      conditions,
    });
    const planId = await addSavedPlan(
      validatedInput.userId,
      validatedInput.plan,
      validatedInput.conditions
    );
    return { planId };
  } catch (e) {
    if (e instanceof z.ZodError) {
        return { error: `Invalid input: ${e.errors.map(err => err.message).join(', ')}` };
    }
    if (e instanceof Error) {
        return { error: e.message };
    }
    return { error: 'An unexpected error occurred while saving the plan.' };
  }
}

