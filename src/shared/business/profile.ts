import type { BusinessIncentive, BusinessModules, BusinessProfile } from '@/lib/types';

export const BUSINESS_PROFILE_SCHEMA_VERSION = 2;

/**
 * Safely converts a Firestore Timestamp, Date, or string to an ISO string.
 * Handles the `toDate()` interface from both Admin and Client SDKs.
 */
function safeSerializeTimestamp(value: unknown): string | undefined {
  if (!value) return undefined;
  if (typeof value === 'string') return value;
  if (value instanceof Date) return value.toISOString();
  if (typeof value === 'object' && 'toDate' in value && typeof (value as { toDate: () => Date }).toDate === 'function') {
    return (value as { toDate: () => Date }).toDate().toISOString();
  }
  // Fallback: try seconds-based Firestore Timestamp shape
  if (typeof value === 'object' && 'seconds' in value) {
    const seconds = (value as { seconds: number }).seconds;
    if (typeof seconds === 'number') return new Date(seconds * 1000).toISOString();
  }
  return undefined;
}

const INCENTIVE_TYPES: BusinessIncentive['type'][] = [
  'discount_percent',
  'bonus_points',
  'bundle',
  'service_credit',
];

function normalizeOptionalString(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : undefined;
}

function normalizeRequiredString(value: unknown, fallback: string): string {
  return normalizeOptionalString(value) ?? fallback;
}

function normalizeOptionalNumber(value: unknown): number | undefined {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string' && value.trim().length > 0) {
    const parsed = Number(value);
    if (Number.isFinite(parsed)) return parsed;
  }
  return undefined;
}

function normalizeStringArray(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  const entries = value
    .filter((entry): entry is string => typeof entry === 'string')
    .map((entry) => entry.trim())
    .filter(Boolean);
  return Array.from(new Set(entries));
}

function normalizeBoolean(value: unknown, fallback: boolean): boolean {
  return typeof value === 'boolean' ? value : fallback;
}

function readModuleEnabled(value: unknown, fallback: boolean): boolean {
  if (!value || typeof value !== 'object') return fallback;
  return normalizeBoolean((value as { enabled?: unknown }).enabled, fallback);
}

export function normalizeManagedBusinessIds(value: unknown): string[] {
  return normalizeStringArray(value);
}

export function buildDefaultBusinessModules(): BusinessModules {
  return {
    analytics: { enabled: true },
    demand: { enabled: true },
    finance: { enabled: true },
    inventory: { enabled: true },
    offerings: { enabled: true },
    regulars: { enabled: true },
    reservations: { enabled: true },
  };
}

export function normalizeBusinessModules(value: unknown): BusinessModules {
  const source = value && typeof value === 'object' ? (value as Record<string, unknown>) : {};
  const defaults = buildDefaultBusinessModules();

  return {
    analytics: { enabled: readModuleEnabled(source.analytics, defaults.analytics.enabled) },
    demand: { enabled: readModuleEnabled(source.demand, defaults.demand.enabled) },
    finance: { enabled: readModuleEnabled(source.finance, defaults.finance.enabled) },
    inventory: { enabled: readModuleEnabled(source.inventory, defaults.inventory.enabled) },
    offerings: { enabled: readModuleEnabled(source.offerings, defaults.offerings.enabled) },
    regulars: { enabled: readModuleEnabled(source.regulars, defaults.regulars.enabled) },
    reservations: { enabled: readModuleEnabled(source.reservations, defaults.reservations.enabled) },
  };
}

export function normalizeBusinessIncentives(value: unknown): BusinessIncentive[] {
  if (!Array.isArray(value)) return [];

  const parsed: BusinessIncentive[] = [];

  value.forEach((item) => {
    if (!item || typeof item !== 'object') return;

    const incentive = item as Partial<BusinessIncentive>;
    if (
      typeof incentive.id !== 'string' ||
      typeof incentive.title !== 'string' ||
      typeof incentive.isActive !== 'boolean' ||
      !incentive.type ||
      !INCENTIVE_TYPES.includes(incentive.type) ||
      !Number.isFinite(incentive.value) ||
      !Number.isFinite(incentive.threshold)
    ) {
      return;
    }

    parsed.push({
      id: incentive.id,
      title: incentive.title.trim(),
      description: normalizeOptionalString(incentive.description),
      type: incentive.type,
      value: incentive.value,
      threshold: incentive.threshold,
      isActive: incentive.isActive,
      createdAt: incentive.createdAt,
      updatedAt: incentive.updatedAt,
    } as BusinessIncentive);
  });

  return parsed;
}

type BusinessRecordInput = Partial<BusinessProfile> & Record<string, unknown>;

export function normalizeBusinessProfileData(
  profileData: BusinessRecordInput,
  ownerId: string,
  existingData?: Record<string, unknown>
): Record<string, unknown> {
  const source = { ...(existingData || {}), ...profileData };
  const rawRegularPerks = source.regularPerks;
  const regularPerks = rawRegularPerks && typeof rawRegularPerks === 'object'
    ? {
        discountPercent: normalizeOptionalNumber((rawRegularPerks as { discountPercent?: unknown }).discountPercent),
        lineSkip: normalizeBoolean((rawRegularPerks as { lineSkip?: unknown }).lineSkip, false),
        suggestionAccess: normalizeBoolean(
          (rawRegularPerks as { suggestionAccess?: unknown }).suggestionAccess,
          true
        ),
      }
    : undefined;

  const normalized: Record<string, unknown> = {
    ...source,
    ownerId,
    schemaVersion: BUSINESS_PROFILE_SCHEMA_VERSION,
    modules: normalizeBusinessModules(source.modules),
    name: normalizeRequiredString(source.name, 'My Business'),
    address: normalizeRequiredString(source.address, 'Address pending'),
    logoURL: normalizeOptionalString(source.logoURL),
    description: normalizeOptionalString(source.description),
    placeId: normalizeOptionalString(source.placeId),
    photos: normalizeStringArray(source.photos),
    menu: normalizeOptionalString(source.menu),
    promotions: normalizeOptionalString(source.promotions),
    endOfDayDeals: normalizeOptionalString(source.endOfDayDeals),
    adTier: source.adTier === 'premium' ? 'premium' : source.adTier === 'standard' ? 'standard' : undefined,
    adIsActive: typeof source.adIsActive === 'boolean' ? source.adIsActive : false,
    adKeywords: normalizeStringArray(source.adKeywords),
    adCredits: normalizeOptionalNumber(source.adCredits) ?? 0,
    localFocusAreas: normalizeStringArray(source.localFocusAreas),
    incentives: normalizeBusinessIncentives(source.incentives),
    isOverflowMode: normalizeBoolean(source.isOverflowMode, false),
    overflowPartners: normalizeStringArray(source.overflowPartners),
    regularThreshold: normalizeOptionalNumber(source.regularThreshold),
    regularPerks,
    acceptsReservations:
      typeof source.acceptsReservations === 'boolean' ? source.acceptsReservations : undefined,
    maxConcurrentReservations: normalizeOptionalNumber(source.maxConcurrentReservations),
    menuItems: Array.isArray(source.menuItems) ? source.menuItems : [],
    latitude: normalizeOptionalNumber(source.latitude),
    longitude: normalizeOptionalNumber(source.longitude),
    geohash: normalizeOptionalString(source.geohash),
  };

  return normalized;
}

export function toBusinessProfileSnapshot(
  businessId: string,
  data: Record<string, unknown>
): BusinessProfile {
  const ownerId = normalizeOptionalString(data.ownerId) ?? businessId;

  return {
    id: businessId,
    ...normalizeBusinessProfileData(data, ownerId, data),
    createdAt: safeSerializeTimestamp(data.createdAt) ?? new Date().toISOString(),
    updatedAt: safeSerializeTimestamp(data.updatedAt) ?? new Date().toISOString(),
  } as BusinessProfile;
}
