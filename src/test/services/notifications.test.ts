import { beforeEach, describe, expect, it, vi } from 'vitest';
import { checkSavedPlanConditions } from '@/services/notifications';
import { getSavedPlans } from '@/services/server/firestore';
import { getWeather } from '@/services/weather';
import { clearCache } from '@/lib/cache';
import type { SavedPlan } from '@/lib/types';

const getSavedPlansMock = vi.mocked(getSavedPlans);
const getWeatherMock = vi.mocked(getWeather);

describe('checkSavedPlanConditions', () => {
  beforeEach(() => {
    clearCache();
    getSavedPlansMock.mockReset();
    getWeatherMock.mockReset();
  });

  it('returns an empty array when there are no saved plans', async () => {
    getSavedPlansMock.mockResolvedValueOnce([]);

    const result = await checkSavedPlanConditions('user-1');

    expect(result).toEqual([]);
    expect(getWeatherMock).not.toHaveBeenCalled();
  });

  it('returns matching plans when weather conditions are satisfied', async () => {
    const plan: SavedPlan = {
      id: 'plan-1',
      userId: 'user-1',
      title: 'Sunny Day Adventure',
      description: 'Enjoy the sunshine at local favorites.',
      activities: ['Visit the botanical garden', 'Picnic in the park'],
      suggestedDate: 'Next weekend',
      createdAt: new Date().toISOString(),
      conditions: {
        location: 'Test City',
        weather: 'sunny',
        temperature: 72,
      },
    };

    getSavedPlansMock.mockResolvedValue([plan]);
    getWeatherMock.mockResolvedValue({
      condition: 'sunny',
      temperature: 74,
      description: 'Clear skies',
    });

    const firstResult = await checkSavedPlanConditions('user-1');

    expect(firstResult).toHaveLength(1);
    expect(firstResult[0]).toMatchObject({ id: 'plan-1' });
    expect(getWeatherMock).toHaveBeenCalledTimes(1);

    getWeatherMock.mockClear();

    const secondResult = await checkSavedPlanConditions('user-1');

    expect(secondResult).toHaveLength(1);
    // getWeatherMock is called again because the caching logic was moved into the weather service itself,
    // which is completely mocked in this test.
  });
});

