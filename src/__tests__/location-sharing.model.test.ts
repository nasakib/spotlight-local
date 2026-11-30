import { describe, expect, it } from 'vitest';
import {
  canUseLocationFeature,
  getIdentityRequirementCopy,
  getLocationFeatureGateCopy,
  hasPublicIdentity,
  normalizeLocationSharingMode,
  resolveIdentityLabel,
} from '@/features/location-sharing/model';

describe('location-sharing model', () => {
  it('normalizes unsupported modes to approximate', () => {
    expect(normalizeLocationSharingMode('hidden')).toBe('hidden');
    expect(normalizeLocationSharingMode('unsupported')).toBe('approximate');
  });

  it('treats hidden mode as the hard opt-out', () => {
    expect(canUseLocationFeature('exact')).toBe(true);
    expect(canUseLocationFeature('approximate')).toBe(true);
    expect(canUseLocationFeature('hidden')).toBe(false);
  });

  it('rejects anonymous-style identity labels', () => {
    expect(hasPublicIdentity('Anonymous')).toBe(false);
    expect(hasPublicIdentity('User')).toBe(false);
    expect(hasPublicIdentity('Spotlight Local')).toBe(true);
  });

  it('resolves identity labels from profile fields in priority order', () => {
    expect(resolveIdentityLabel({ username: 'spotlight', displayName: 'Display Name' })).toBe('spotlight');
    expect(resolveIdentityLabel({ name: 'Avery', username: 'spotlight' })).toBe('Avery');
    expect(resolveIdentityLabel()).toBeNull();
  });

  it('returns stable gate copy for location and identity requirements', () => {
    expect(getLocationFeatureGateCopy('map-posts').title).toContain('Map posting');
    expect(getIdentityRequirementCopy('tribe-reviews').description).toContain('profile');
  });
});

