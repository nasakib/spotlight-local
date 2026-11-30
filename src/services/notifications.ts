'use server';

import { getSavedPlans } from './server/firestore';
import { getWeather } from './weather';
import type { SavedPlan } from '@/lib/types';

/**
 * Checks a user's saved plans against the current real-time weather forecast.
 * This is called by the client when the user is active.
 * @param userId The ID of the user.
 * @returns A promise that resolves to an array of plans whose conditions are met.
 */
export async function checkSavedPlanConditions(userId: string): Promise<SavedPlan[]> {
  const savedPlans = await getSavedPlans(userId);
  if (savedPlans.length === 0) {
    return [];
  }

  const matchingPlans: SavedPlan[] = [];

  for (const plan of savedPlans) {
    const planConditions = plan.conditions;
    if (!planConditions || !planConditions.location) continue;

    try {
      const realWeather = await getWeather(planConditions.location);

      if (!realWeather) {
        continue;
      }
      
      let conditionsMet = true;

      // Check weather condition
      if (planConditions.weather && realWeather.condition && planConditions.weather !== 'any' && planConditions.weather.toLowerCase() !== realWeather.condition) {
        conditionsMet = false;
      }

      // Check temperature (allow a +/- 5 degree range for a match)
      if (planConditions.temperature && realWeather.temperature && Math.abs(planConditions.temperature - realWeather.temperature) > 5) {
        conditionsMet = false;
      }
      
      if (conditionsMet) {
        matchingPlans.push(plan);
      }
    } catch {
        // Errors are handled in the weather service. Continue to next plan.
    }
  }
  
  return matchingPlans;
}
