/**
 * @fileoverview Re-exports from modular social service files.
 * Import from '@/services/server/social' continues to work.
 */
export { searchUsers, batchGetUsers, batchGetBusinesses } from './social/users';
export type { UserSearchResult, UserProfileData, BusinessProfileData } from './social/users';

export {
  getPulse,
  getFollowingPulse,
  getLocalPulse,
  getPostsByCity,
  getActorPosts,
  getTribePosts,
  getComments,
} from './social/posts-queries';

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
} from './social/posts-mutations';

export {
  followActor,
  unfollowActor,
  getFollowers,
  getFollowing,
  isFollowing,
} from './social/connections';

export {
  calculateDegreesOfSeparation,
  getSuggestedConnections,
} from './social/degrees';
export type { SuggestedConnection } from './social/degrees';

export {
  getOrCreateDmThread,
  createGroupThread,
  getOrCreateTribeThread,
  sendMessage,
  getMessages,
  getUserThreads,
  getThreadInfo,
} from './social/messaging';
export type { ChatThreadData, ChatMessageData } from './social/messaging';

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

export {
  getTrendingPosts,
  searchPosts,
} from './social/trending';

export {
  createNotification,
  getNotifications,
  markNotificationAsRead,
  markAllNotificationsAsRead,
  getUnreadNotificationCount,
} from './social/notifications';
export type { NotificationData, NotificationType } from './social/notifications';

