/**
 * Social features service barrel.
 *
 * Re-exports every public symbol from the domain modules so that
 * existing imports from `@/services/server/social` keep working.
 */

// Users & search
export { searchUsers, batchGetUsers, batchGetBusinesses } from './users';
export type { UserSearchResult, UserProfileData, BusinessProfileData } from './users';

// Posts (CRUD, pulse, likes, comments, reposts)
export {
  getPulse,
  getFollowingPulse,
  getLocalPulse,
  getPostsByCity,
  getActorPosts,
  getTribePosts,
  getComments,
} from './posts-queries';

export {
  createPost,
  votePost,
  voteOnPoll,
  repostPost,
  addComment,
  updatePost,
  deletePost,
  updateComment,
  deleteComment,
} from './posts-mutations';

// Trending & search
export {
  getTrendingPosts,
  searchPosts,
} from './trending';

// Connections (follow / unfollow)
export {
  followActor,
  unfollowActor,
  getFollowers,
  getFollowing,
  isFollowing,
} from './connections';

export { calculateDegreesOfSeparation, getSuggestedConnections } from './degrees';
export type { SuggestedConnection } from './degrees';

// Messaging (DMs, groups, tribe threads)
export {
  getOrCreateDmThread,
  createGroupThread,
  getOrCreateTribeThread,
  sendMessage,
  getMessages,
  getUserThreads,
  toggleThreadAi,
  getThreadInfo,
} from './messaging';
export type { ChatThreadData, ChatMessageData } from './messaging';

// Tribes
export {
  createTribe,
  getTribes,
  joinTribe,
  leaveTribe,
  isTribeMember,
  toggleTribeAi,
  getTribeById,
  getTribeControlBoard,
  addTribeCoCreator,
  voteOnTribeDirective,
  vetoTribeDirective,
  deleteTribe,
  generateTribeInvite,
  getTribeInvite,
  requestToJoinTribe,
  approveJoinRequest,
  banUserFromTribe,
  reportContent,
} from '@/features/tribes/server/db';
export type {
  TribeData,
  TribeInvite,
  JoinRequest,
  ModerationReport,
  TribeDirectiveKey,
  TribeDirectiveStatus,
  TribeGovernanceUser,
  TribeDirectiveVote,
  TribeDirectiveProposal,
  TribeDirectiveBoardItem,
  TribeControlBoardData,
} from '@/features/tribes/server/db';

// Notifications
export {
  createNotification,
  getNotifications,
  markNotificationAsRead,
  markAllNotificationsAsRead,
  getUnreadNotificationCount,
} from './notifications';
export type { NotificationData, NotificationType } from './notifications';

