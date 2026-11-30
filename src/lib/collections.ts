/**
 * Centralized Firestore collection and subcollection path constants.
 * All database code should reference these instead of hardcoded strings.
 */

// Top-level collections
export const COLLECTIONS = {
  USERS: 'users',
  SOCIAL_POSTS: 'social_posts',
  CONNECTIONS: 'connections',
  CHAT_THREADS: 'chat_threads',
  TRIBES: 'tribes',
  PLATFORM_ESCALATIONS: 'platform_escalations',
  PUBLIC_PLANS: 'publicPlans',
  BUSINESSES: 'businesses',
  TRANSACTIONS: 'transactions',
  RECOMMENDATIONS: 'recommendations',
  OFFERINGS: 'offerings',
  RESERVATIONS: 'reservations',
  USER_RELIABILITY: 'user_reliability',
  DEMAND_SIGNALS: 'demand_signals',
  EVENTS: 'events',
  LEDGER: 'ledger',
  RATE_LIMITS: 'rate_limits',
  ORDERS: 'orders',
  AD_CAMPAIGNS: 'ad_campaigns',
  SOCIAL_STORIES: 'social_stories',
} as const;

// Subcollections
export const SUBCOLLECTIONS = {
  SAVED_SPOTS: 'saved_spots',
  SAVED_PLANS: 'saved_plans',
  PLANS: 'plans',
  MESSAGES: 'messages',
  COMMENTS: 'comments',
  VOTES: 'votes',
  SOCIAL_PULSE: 'social_posts',
  LIKES: 'likes',
  REPOSTS: 'reposts',
  MEMBERS: 'members',
  CHAT: 'chat',
  REGULARS: 'regulars',
  NOTIFICATIONS: 'notifications',
  INVITES: 'invites',
  JOIN_REQUESTS: 'join_requests',
  MODERATION_DECISIONS: 'moderation_decisions',
  REPORTS: 'reports',
  DIRECTIVES: 'directives',
  INVENTORY: 'inventory',
  FCM_TOKENS: 'fcm_tokens',
} as const;


