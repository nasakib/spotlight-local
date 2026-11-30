import { z } from 'zod';

/**
 * Zod schema for a business incentive configured from analytics.
 */
export const BusinessIncentiveSchema = z.object({
  /** The unique identifier for the incentive. */
  id: z.string(),
  /** Incentive title displayed to business owners. */
  title: z.string().min(1, 'Incentive title is required.'),
  /** Optional explanation of how this incentive works. */
  description: z.string().optional(),
  /** Incentive strategy category. */
  type: z.enum(['discount_percent', 'bonus_points', 'bundle', 'service_credit']),
  /** Numeric reward value (e.g. 10% or 50 points). */
  value: z.number(),
  /** Target threshold to activate this incentive. */
  threshold: z.number().default(0),
  /** Whether the incentive is currently active. */
  isActive: z.boolean().default(true),
  /** Timestamp indicating when the incentive was created. */
  createdAt: z.any().optional(),
  /** Timestamp indicating when the incentive was last updated. */
  updatedAt: z.any().optional(),
});

/**
 * Type definition for a BusinessIncentive.
 */
export type BusinessIncentive = z.infer<typeof BusinessIncentiveSchema>;

/**
 * Zod schema for business inventory items, including UPC-linked records.
 */
export const BusinessInventoryItemSchema = z.object({
  /** The unique inventory item ID. */
  id: z.string(),
  /** The UPC or barcode identifier. */
  upc: z.string().min(4, 'UPC is required.'),
  /** Human-readable product name. */
  name: z.string().min(1, 'Product name is required.'),
  /** Optional brand/manufacturer label. */
  brand: z.string().optional(),
  /** Optional extended product description. */
  description: z.string().optional(),
  /** Unit price configured by the business. */
  price: z.number().min(0),
  /** Currency code for pricing. */
  currency: z.string().default('USD'),
  /** Quantity currently in stock. */
  quantity: z.number().min(0).default(0),
  /** Source used to create this record. */
  source: z.enum(['manual', 'upc_lookup', 'csv_upload']).default('manual'),
  /** Timestamp indicating when the item was created. */
  createdAt: z.any(),
  /** Timestamp indicating when the item was last updated. */
  updatedAt: z.any(),
});

/**
 * Type definition for a BusinessInventoryItem.
 */
export type BusinessInventoryItem = z.infer<typeof BusinessInventoryItemSchema>;

export const BusinessModuleSchema = z.object({
  enabled: z.boolean().default(true),
});

export const BusinessModulesSchema = z.object({
  analytics: BusinessModuleSchema.default({ enabled: true }),
  demand: BusinessModuleSchema.default({ enabled: true }),
  finance: BusinessModuleSchema.default({ enabled: true }),
  inventory: BusinessModuleSchema.default({ enabled: true }),
  offerings: BusinessModuleSchema.default({ enabled: true }),
  regulars: BusinessModuleSchema.default({ enabled: true }),
  reservations: BusinessModuleSchema.default({ enabled: true }),
});

export type BusinessModules = z.infer<typeof BusinessModulesSchema>;

/**
 * Zod schema defining the structure of a Business Profile.
 * Represents a business entity on the Spotlight Local platform.
 */
export const BusinessProfileSchema = z.object({
  /** The unique ID of the business profile. */
  id: z.string(),
  /** Version marker for normalized business documents. */
  schemaVersion: z.number().int().positive().optional(),
  /** The user ID of the owner/manager of the business. */
  ownerId: z.string(),
  /** The name of the business. */
  name: z.string().min(1, 'Business name is required.'),
  /** Optional business logo used by the actor switcher and cards. */
  logoURL: z.string().optional(),
  /** The physical address of the business. */
  address: z.string().min(1, 'Address is required.'),
  /** A description of the business. */
  description: z.string().optional(),
  /** Optional Google Place ID used to match live place data. */
  placeId: z.string().optional(),
  /** List of URLs for photos associated with the business. */
  photos: z.array(z.string()).optional(),
  /** URL or text representing the business's menu. */
  menu: z.string().optional(),
  /** Description of ongoing promotions. */
  promotions: z.string().optional(),
  /** Special deals that occur towards the end of the business day. */
  endOfDayDeals: z.string().optional(),
  /** The ad tier level of the business (standard or premium). */
  adTier: z.enum(['standard', 'premium']).optional(),
  /** Indicates if the business currently has an active ad campaign. */
  adIsActive: z.boolean().optional(),
  /** List of keywords associated with the business for ad targeting. */
  adKeywords: z.array(z.string()).optional(),
  /** The number of ad credits available to the business. */
  adCredits: z.number().optional(),
  /** Locally-focused priorities used by the business AI advisor. */
  localFocusAreas: z.array(z.string()).optional(),
  /** Feature toggles grouped for future business tooling expansion. */
  modules: BusinessModulesSchema.optional(),
  /** Incentives configured directly from analytics tools. */
  incentives: z.array(BusinessIncentiveSchema).optional(),
  /** Flag to indicate if the business is at full capacity and pushing overflow traffic to partners. */
  isOverflowMode: z.boolean().optional(),
  /** List of business IDs that act as overflow partners. */
  overflowPartners: z.array(z.string()).optional(),
  /** Minimum visit count required for a user to be considered a 'regular'. */
  regularThreshold: z.number().optional(),
  /** Perks granted to users who reach the 'regular' status. */
  regularPerks: z.object({
    /** Percentage discount offered to regulars. */
    discountPercent: z.number().optional(),
    /** Flag allowing regulars to skip the line. */
    lineSkip: z.boolean().default(false),
    /** Flag allowing regulars to access or submit menu suggestions. */
    suggestionAccess: z.boolean().default(true),
  }).optional(),
  /** Flag indicating if the business accepts reservations through the platform. */
  acceptsReservations: z.boolean().optional(),
  /** The maximum number of concurrent reservations allowed. */
  maxConcurrentReservations: z.number().optional(),
  /** Structured list of menu items offered by the business. */
  menuItems: z.array(z.lazy(() => MenuItemSchema)).optional(),
  /** The geographic latitude of the business. */
  latitude: z.number().optional(),
  /** The geographic longitude of the business. */
  longitude: z.number().optional(),
  /** The geohash string for location-based querying. */
  geohash: z.string().optional(),

  // --- TAX & COMPLIANCE (future-proofing) ---
  /** Federal Employer Identification Number (EIN) or equivalent tax ID. */
  taxId: z.string().optional(),
  /** Whether the business is tax-exempt. */
  taxExempt: z.boolean().optional(),
  /** URL to the uploaded tax exemption certificate. */
  taxExemptCertificateUrl: z.string().optional(),
  /** US state codes where the business has established tax nexus. */
  nexusStates: z.array(z.string()).optional(),
  /** Default tax calculation mode for this business. */
  defaultTaxMode: z.enum(['goods', 'services', 'mixed']).optional(),

  /** Timestamp indicating when the profile was created. */
  createdAt: z.any(),
  /** Timestamp indicating when the profile was last updated. */
  updatedAt: z.any(),
});

/**
 * Type definition for a BusinessProfile.
 */
export type BusinessProfile = z.infer<typeof BusinessProfileSchema>;

// =================================================================
// MENU ITEMS (used by business profiles and reservations)
// =================================================================

/**
 * Zod schema defining a single item on a business's menu.
 */
export const MenuItemSchema = z.object({
  /** The unique ID of the menu item. */
  id: z.string(),
  /** The name of the menu item. */
  name: z.string(),
  /** A description of the menu item. */
  description: z.string().optional(),
  /** The price of the menu item. */
  price: z.number().optional(),
  /** The category the item falls under (e.g., 'Appetizers', 'Drinks'). */
  category: z.string().optional(),
  /** Indicates if the item is currently available to order. */
  isAvailable: z.boolean().default(true),
});

/**
 * Type definition for a MenuItem.
 */
export type MenuItem = z.infer<typeof MenuItemSchema>;

// =================================================================
// REGULAR STATUS — tracks visit frequency per user/business pair
// =================================================================

/**
 * Zod schema tracking the loyalty/regular status of a user at a specific business.
 */
export const RegularStatusSchema = z.object({
  /** The unique ID of the regular status record. */
  id: z.string(),
  /** The ID of the user. */
  userId: z.string(),
  /** The ID of the business. */
  businessId: z.string(),
  /** The total number of recorded visits. */
  visitCount: z.number().default(0),
  /** An array of dates the user visited the business. */
  visitDates: z.array(z.string()).default([]),
  /** Indicates whether the user has surpassed the business's 'regular' threshold. */
  isRegular: z.boolean().default(false),
  /** Timestamp indicating when the user achieved 'regular' status. */
  regularSince: z.string().optional(),
  /** The specific tier of loyalty ('visitor', 'regular', 'vip'). */
  tier: z.enum(['visitor', 'regular', 'vip']).default('visitor'),
  /** The perks currently granted to the user at this business. */
  perks: z.object({
    /** Discount percentage. */
    discountPercent: z.number().optional(),
    /** Ability to skip the line. */
    lineSkip: z.boolean().default(false),
    /** Ability to make suggestions to the business. */
    suggestionAccess: z.boolean().default(false),
  }).optional(),
  /** Timestamp indicating when the record was created. */
  createdAt: z.any(),
  /** Timestamp indicating when the record was last updated. */
  updatedAt: z.any(),
});

/**
 * Type definition for a RegularStatus.
 */
export type RegularStatus = z.infer<typeof RegularStatusSchema>;

// =================================================================
// RESERVATIONS — user notifies business of intent + order
// =================================================================

/**
 * Zod schema defining a reservation made by a user at a business, optionally including order items.
 */
export const ReservationSchema = z.object({
  /** The unique ID of the reservation. */
  id: z.string(),
  /** The ID of the user making the reservation. */
  userId: z.string(),
  /** The name of the user making the reservation. */
  userName: z.string().optional(),
  /** The ID of the business where the reservation is placed. */
  businessId: z.string(),
  /** The name of the business. */
  businessName: z.string(),
  /** The expected date and time of arrival. */
  expectedArrivalAt: z.string(),
  /** Optional list of menu items pre-ordered for the reservation. */
  orderItems: z.array(z.object({
    /** The ID of the menu item. */
    menuItemId: z.string().optional(),
    /** The name of the menu item. */
    name: z.string(),
    /** The quantity ordered. */
    quantity: z.number().default(1),
    /** Any special instructions or notes for the item. */
    notes: z.string().optional(),
  })).optional(),
  /** A general note for the entire reservation/order. */
  orderNote: z.string().optional(),
  /** The current status of the reservation. */
  status: z.enum(['pending', 'confirmed', 'checked_in', 'cancelled', 'no_show']),
  /** Timestamp indicating when the user was physically checked in. */
  checkedInAt: z.string().optional(),
  /** Timestamp indicating when the reservation was created. */
  createdAt: z.any(),
  /** Timestamp indicating when the reservation was last updated. */
  updatedAt: z.any(),
});

/**
 * Type definition for a Reservation.
 */
export type Reservation = z.infer<typeof ReservationSchema>;

// =================================================================
// PREDICTIVE DEMAND SIGNAL
// =================================================================

/**
 * Zod schema defining predictive demand analytics for a business within a specific time window.
 */
export const DemandSignalSchema = z.object({
  /** The ID of the business. */
  businessId: z.string(),
  /** The start time of the demand window. */
  windowStart: z.string(),
  /** The end time of the demand window. */
  windowEnd: z.string(),
  /** The estimated number of users currently in the geographic vicinity. */
  nearbyUserCount: z.number(),
  /** The estimated number of nearby users whose profiles match the business's target demographic. */
  relevantUserCount: z.number(),
  /** A calculated score representing the density of foot traffic in the area. */
  densityScore: z.number().optional(),
  /** The number of upcoming reservations within this window. */
  incomingReservations: z.number(),
  /** The overall calculated demand score indicating how busy the business is likely to be. */
  demandScore: z.number(),
  /** AI recommendation on whether the business should activate an ad campaign to capture demand. */
  shouldAdvertise: z.boolean().optional(),
  /** List of geographic zones recommended for targeting ads. */
  recommendedZones: z.array(z.string()).optional(),
  /** A human-readable summary of the demand signal and recommendations. */
  recommendationSummary: z.string().optional(),
  /** Timestamp indicating when this demand signal was calculated. */
  updatedAt: z.any(),
});

/**
 * Type definition for a DemandSignal.
 */
export type DemandSignal = z.infer<typeof DemandSignalSchema>;

