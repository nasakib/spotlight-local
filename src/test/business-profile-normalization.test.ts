import { describe, expect, it } from 'vitest';

import {
  BUSINESS_PROFILE_SCHEMA_VERSION,
  normalizeBusinessProfileData,
  normalizeManagedBusinessIds,
  toBusinessProfileSnapshot,
} from '@/shared/business/profile';

describe('business profile normalization', () => {
  it('deduplicates managed business ids', () => {
    expect(normalizeManagedBusinessIds(['biz-1', ' biz-1 ', '', null, 'biz-2'])).toEqual([
      'biz-1',
      'biz-2',
    ]);
  });

  it('builds a canonical business snapshot from legacy-shaped data', () => {
    const profile = toBusinessProfileSnapshot('owner-1', {
      name: 'North Cafe',
      address: '101 Main St',
      photos: ['https://example.com/a.png', 'https://example.com/a.png', ''],
      modules: {
        inventory: { enabled: false },
      },
      incentives: [
        {
          id: 'incentive-1',
          title: 'Loyalty bonus',
          type: 'bonus_points',
          value: 10,
          threshold: 2,
          isActive: true,
        },
        {
          id: 'broken',
          title: 'Bad incentive',
          type: 'invalid',
          value: 0,
          threshold: 0,
          isActive: true,
        },
      ],
    });

    expect(profile.ownerId).toBe('owner-1');
    expect(profile.schemaVersion).toBe(BUSINESS_PROFILE_SCHEMA_VERSION);
    expect(profile.modules?.inventory.enabled).toBe(false);
    expect(profile.modules?.finance.enabled).toBe(true);
    expect(profile.photos).toEqual(['https://example.com/a.png']);
    expect(profile.incentives).toHaveLength(1);
  });

  it('preserves unknown fields while normalizing known properties', () => {
    const legacyProfile = {
      name: 'South Cafe',
      address: '202 Main St',
      photos: ['https://example.com/logo.png', 42],
      customFeatureFlag: 'keep-me',
    } as unknown as Parameters<typeof normalizeBusinessProfileData>[0];

    const normalized = normalizeBusinessProfileData(
      legacyProfile,
      'owner-2'
    );

    expect(normalized.customFeatureFlag).toBe('keep-me');
    expect(normalized.photos).toEqual(['https://example.com/logo.png']);
    expect(normalized.schemaVersion).toBe(BUSINESS_PROFILE_SCHEMA_VERSION);
  });
});
