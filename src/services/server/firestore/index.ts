/**
 * Firestore service barrel.
 *
 * Re-exports every public symbol from the domain modules so that
 * existing imports from `@/services/server/firestore` keep working.
 */

// Users
export {
  searchUsersByName,
  getUserProfilesFromDb,
  getUserProfile,
  createOrUpdateUser,
} from './users';

// Saved spots
export { getSavedSpotsByUserId, saveSpotForUser, deleteSavedSpotForUser } from './saved-spots';

// Recommendations
export { getAllRecommendations, getRecommendationsByPlaceId } from './recommendations';

// Public plans & chat
export {
  addPublicPlan,
  getAllPublicPlans,
  getPublicPlanById,
  joinPublicPlan,
  addChatMessageToPlan,
} from './public-plans';

// Business profiles
export {
  createBusinessProfile,
  upsertBusinessProfile,
  getBusinessProfileForUser,
  getBusinessProfileByBusinessId,
  getBusinessProfilesForOwner,
  getBusinessProfileById,
  getAllBusinessProfilesWithPromotions,
  updateMenu,
  getMenu,
  updateBusinessConfig,
  addCreditsToBusiness,
  addCreditsToBusinessForSession,
  topOffBusinessFromUserBalance,
  addBusinessIncentive,
  setBusinessIncentiveStatus,
} from '@/features/business/server/db';

// Business inventory
export {
  getInventoryForBusiness,
  upsertInventoryItemByUpc,
  importInventoryCsv,
} from './business-inventory';

// Financial ledger
export {
  getTransactionById,
  getTransactionByIdForUser,
  getTransactionsForUser,
  upsertCompletedCheckoutTransaction,
  upsertFailedCheckoutTransaction,
  markTransactionRefundedByCharge,
} from './transactions';

// Conditional / saved plans
export { addSavedPlan, getSavedPlans, deleteSavedPlan } from './conditional-plans';

// Offerings & Votes
export * from './offerings';

// Regulars
export { recordVisit, getRegularStatus, getRegularsForBusiness, revokeRegularStatus } from './regulars';

// Reservations
export { createReservation, confirmReservation, checkInReservation, cancelReservation, markNoShow, getUserReservations, getBusinessReservations } from './reservations';

// Reliability
export { getReliability, updateReliability, checkSuspension } from './reliability';

// Demand
export { computeDemandSignal, getDemandSignal } from './demand';

// Microtransactions
export {
  deductCredits,
  grantCredits,
  transferCredits,
  getBalanceForActor,
  getLedgerHistoryForActor,
  addCreditsToActorForSession,
} from './microtransactions';

export type {
  DeductCreditsResult,
  GrantCreditsResult,
  TransferCreditsResult,
  LedgerEntry,
} from './microtransactions';

