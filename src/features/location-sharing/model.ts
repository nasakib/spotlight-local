export type LocationSharingMode = 'exact' | 'approximate' | 'hidden';

export type LocationRestrictedFeature = 'map-posts';

export type IdentityRestrictedFeature = 'map-posts' | 'tribe-reviews';

export interface FeatureGateCopy {
  title: string;
  description: string;
}

const DEFAULT_LOCATION_MODE: LocationSharingMode = 'approximate';

export function normalizeLocationSharingMode(value: unknown): LocationSharingMode {
  if (value === 'exact' || value === 'approximate' || value === 'hidden') {
    return value;
  }

  return DEFAULT_LOCATION_MODE;
}

export function resolveIdentityLabel(source?: {
  identityLabel?: unknown;
  name?: unknown;
  username?: unknown;
  displayName?: unknown;
}): string | null {
  if (!source) return null;

  const candidates = [source.identityLabel, source.name, source.username, source.displayName];

  for (const candidate of candidates) {
    if (typeof candidate !== 'string') continue;

    const normalized = candidate.trim();
    if (normalized.length > 0) {
      return normalized;
    }
  }

  return null;
}

export function hasPublicIdentity(identityLabel: string | null | undefined): boolean {
  if (!identityLabel) return false;

  const normalized = identityLabel.trim().toLowerCase();
  return normalized.length > 0 && normalized !== 'anonymous' && normalized !== 'user';
}

export function canUseLocationFeature(mode: LocationSharingMode): boolean {
  return mode !== 'hidden';
}

export function getLocationFeatureGateCopy(feature: LocationRestrictedFeature): FeatureGateCopy {
  switch (feature) {
    case 'map-posts':
      return {
        title: 'Map posting is unavailable while location sharing is hidden.',
        description: 'Switch Privacy > Location to Approximate or Exact before publishing identity-linked pins on the local map.',
      };
    default:
      return {
        title: 'This feature is unavailable right now.',
        description: 'Update your privacy settings to continue.',
      };
  }
}

export function getIdentityRequirementCopy(feature: IdentityRestrictedFeature): FeatureGateCopy {
  switch (feature) {
    case 'map-posts':
      return {
        title: 'Complete your profile before posting to the map.',
        description: 'Public map pins stay linked to your profile identity so nearby people can tell who shared them.',
      };
    case 'tribe-reviews':
      return {
        title: 'Tribe reviews must stay profile-linked.',
        description: 'Add a visible profile name before publishing a review so your contribution is tied to your identity.',
      };
    default:
      return {
        title: 'This feature needs a visible profile identity.',
        description: 'Update your profile and try again.',
      };
  }
}

