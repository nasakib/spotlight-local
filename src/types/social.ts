import { z } from 'zod';

/**
 * Zod schema defining a recommendation or review made by a user for a specific place.
 */
export const RecommendationSchema = z.object({
  /** The unique identifier of the recommendation. */
  id: z.string(),
  /** The ID of the user who made the recommendation. */
  userId: z.string(),
  /** The name of the user who made the recommendation. */
  userName: z.string(),
  /** The photo URL of the user who made the recommendation. */
  userPhotoURL: z.string().nullable(),
  /** The unique identifier of the place being recommended. */
  placeId: z.string(),
  /** The name of the place being recommended. */
  placeName: z.string(),
  /** The address of the place being recommended. */
  placeAddress: z.string(),
  /** The text of the review/recommendation. */
  review: z.string().optional(),
  /** Any additional notes attached to the recommendation. */
  notes: z.string().optional(),
  /** List of URLs for photos attached to the recommendation. */
  photos: z.array(z.string()).optional(),
  /** List of URLs for videos attached to the recommendation. */
  videos: z.array(z.string()).optional(),
  /** Timestamp indicating when the recommendation was created. */
  createdAt: z.any().optional(),
});

/**
 * Type definition for a Recommendation.
 */
export type Recommendation = z.infer<typeof RecommendationSchema>;

/**
 * Zod schema defining a vote (upvote/downvote/like) placed on an offering or post.
 */
export const VoteSchema = z.object({
  /** The unique ID of the vote. */
  id: z.string(),
  /** The ID of the user who cast the vote. */
  userId: z.string(),
  /** The ID of the offering or entity being voted on. */
  offeringId: z.string(),
  /** Timestamp indicating when the vote was created. */
  createdAt: z.any(),
});

/**
 * Type definition for a Vote.
 */
export type Vote = z.infer<typeof VoteSchema>;

// =================================================================
// EVENT RECOMMENDATIONS & TRIBE
// =================================================================

/**
 * Zod schema defining the input for generating local event recommendations.
 */
export const EventRecommendationInputSchema = z.object({
  /** The ID of the user requesting event recommendations. */
  userId: z.string().min(1, { message: 'User ID is required.' }),
  /** The location where events should be searched. */
  location: z.string().min(1, { message: 'Location is required.' }),
});

/**
 * Type definition for the input to generate event recommendations.
 */
export type EventRecommendationInput = z.infer<typeof EventRecommendationInputSchema>;

/**
 * Zod schema defining a specific event recommendation.
 */
export const EventRecommendationSchema = z.object({
  /** The title of the recommended event. */
  title: z.string().describe('The title of the event.'),
  /** A short description of the recommended event. */
  description: z.string().describe('A short, engaging description of the event.'),
  /** The category of the event (e.g., Music, Art). */
  category: z.string().describe('The category of the event (e.g., Music, Art).'),
  /** The date and time of the event. */
  date: z.string().describe('The date and time of the event.'),
  /** The name of the venue hosting the event. */
  venue: z.string().describe('The name of the venue where the event is held.'),
  /** The AI's explanation for why this event is recommended. */
  reason: z.string().describe('A brief explanation of why this event is a good recommendation for the user.'),
});

/**
 * Type definition for an EventRecommendation.
 */
export type EventRecommendation = z.infer<typeof EventRecommendationSchema>;

/**
 * Zod schema defining the output format containing a list of event recommendations.
 */
export const EventRecommendationOutputSchema = z.object({
  /** A list of recommended events. */
  events: z.array(EventRecommendationSchema),
});

/**
 * Type definition for the output of the event recommendations AI function.
 */
export type EventRecommendationOutput = z.infer<typeof EventRecommendationOutputSchema>;

/**
 * Zod schema representing a Tribe Event, often user-generated or curated by the platform.
 */
export const TribeEventSchema = z.object({
  /** The unique ID of the tribe event. */
  id: z.string(),
  /** The title of the event. */
  title: z.string(),
  /** The description of the event. */
  description: z.string(),
  /** The category of the event. */
  category: z.string(),
  /** The date and time of the event (ISO string or human readable). */
  date: z.string(), // ISO string or human readable
  /** The name of the venue. */
  venue: z.string(),
  /** The location address or area. */
  location: z.string().optional(),
  /** Optional URL for an image representing the event. */
  imageUrl: z.string().optional(),
  /** Optional external link for tickets or more information. */
  externalUrl: z.string().optional(),
  /** Indicates if the event is featured prominently. */
  isFeatured: z.boolean().default(false),
  /** The ID of the admin or system that featured the event. */
  featuredBy: z.string().nullable().optional(),
  /** Timestamp indicating when the event was created. */
  createdAt: z.any().optional(),
});

/**
 * Type definition for a TribeEvent.
 */
export type TribeEvent = z.infer<typeof TribeEventSchema>;

/**
 * Zod schema representing a standard actor profile shape used in the social pulse.
 * Abstracts away the differences between User and Business profiles for UI rendering.
 */
export const SocialActorSchema = z.object({
  /** The unique ID of the actor. */
  id: z.string(),
  /** The display name of the actor. */
  name: z.string(),
  /** The social handle (e.g., @username) of the actor. */
  handle: z.string().optional(),
  /** The profile image URL of the actor. */
  image: z.string().optional(),
  /** The type of the actor (USER or BUSINESS). */
  type: z.enum(['USER', 'BUSINESS']),
});

/**
 * Type definition for a SocialActor.
 */
export type SocialActor = z.infer<typeof SocialActorSchema>;

/**
 * Zod schema representing a comment on a social pulse post.
 */
export const PostCommentSchema = z.object({
  /** The unique ID of the comment. */
  id: z.string(),
  /** The ID of the parent post this comment belongs to. */
  postId: z.string(),
  /** The text content of the comment. */
  content: z.string(),
  /** The ID of the author who wrote the comment. */
  authorId: z.string(),
  /** The type of the author (USER or BUSINESS). */
  authorType: z.enum(['USER', 'BUSINESS']),
  /** The display name of the author. */
  authorName: z.string(),
  /** The social handle of the author. */
  authorHandle: z.string().optional(),
  /** The profile image URL of the author. */
  authorImage: z.string().optional(),
  /** Authorization tier for verified or premium authors. */
  authorAuthTier: z.number().optional(),
  /** Timestamp indicating when the comment was created. */
  createdAt: z.string(),
  /** Optional ID of an associated plan if the comment discusses one. */
  planId: z.string().optional(),
  /** Optional ID of a parent comment if this is a reply. */
  parentId: z.string().optional(),
  /** URLs to any media attached to the comment. */
  mediaUrls: z.array(z.string()).optional(),
  /** The type of media attached. */
  mediaType: z.enum(['image', 'video', 'audio', 'none']).default('none'),
  /** Latitude coordinate if the comment is geotagged. */
  latitude: z.number().optional(),
  /** Longitude coordinate if the comment is geotagged. */
  longitude: z.number().optional(),
  /** City if the comment is geotagged. */
  city: z.string().optional(),
  /** State if the comment is geotagged. */
  state: z.string().optional(),
  /** Google Place ID if the comment references a specific place. */
  googlePlaceId: z.string().optional(),
  /** Human-readable location name. */
  locationName: z.string().optional(),
});

/**
 * Type definition for a PostComment.
 */
export type PostComment = z.infer<typeof PostCommentSchema>;

export const PostPollSchema = z.object({
  /** The question shown above the poll options. */
  question: z.string().min(1),
  /** The ordered list of poll options. */
  options: z.array(z.string().min(1)).min(2).max(4),
  /** Vote counts keyed by option index. */
  votes: z.record(z.string(), z.number().int().nonnegative()),
}).superRefine((poll, ctx) => {
  if (Object.keys(poll.votes).length !== poll.options.length) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      message: 'Poll vote counts must align with poll options.',
      path: ['votes'],
    });
  }
});

export type PostPoll = z.infer<typeof PostPollSchema>;

/**
 * Zod schema representing a main post on the Spotlight Local social pulse.
 */
export const PostSchema = z.object({
  /** The unique ID of the post (numeric or string depending on backend). */
  id: z.number(),
  /** The text content of the post. */
  content: z.string(),
  /** The ID of the author. */
  authorId: z.string(),
  /** The type of the author (USER or BUSINESS). */
  authorType: z.enum(['USER', 'BUSINESS']),
  /** The display name of the author. */
  authorName: z.string(),
  /** The social handle of the author. */
  authorHandle: z.string().optional(),
  /** The profile image URL of the author. */
  authorImage: z.string().optional(),
  /** Authorization tier for verified or premium authors. */
  authorAuthTier: z.number().optional(),
  /** ID of the tribe this pulse belongs to, if any. */
  tribeId: z.string().optional(),
  /** Google Place ID if the post references a specific place. */
  googlePlaceId: z.string().optional(),
  /** Human-readable location name. */
  locationName: z.string().optional(),
  /** ID of an associated plan if the post shares a plan. */
  planId: z.string().optional(),
  /** URLs to any media attached to the post. */
  mediaUrls: z.array(z.string()).optional(),
  /** The type of media attached. */
  mediaType: z.enum(['image', 'video', 'audio', 'none']).default('none'),
  /** Latitude coordinate if the post is geotagged. */
  latitude: z.number().optional(),
  /** Longitude coordinate if the post is geotagged. */
  longitude: z.number().optional(),
  /** City if the post is geotagged. */
  city: z.string().optional(),
  /** State if the post is geotagged. */
  state: z.string().optional(),
  /** Whether the post location is a broad/general area or a precise current coordinate. */
  locationPrecision: z.enum(['general', 'precise']).optional(),
  /** Timestamp indicating when the post was created. */
  createdAt: z.string(),
  /** Number of upvotes the post has received. */
  upvoteCount: z.number(),
  /** Number of downvotes the post has received. */
  downvoteCount: z.number(),
  /** Number of comments the post has received. */
  commentCount: z.number(),
  /** Number of times the post has been reposted. */
  repostCount: z.number(),
  /** The vote status of the current viewer (up, down, none). */
  userVote: z.enum(['up', 'down', 'none']).optional(),
  /** Indicates if this pulse is a repost of another post. */
  isReposted: z.boolean().optional(),
  /** Indicates if the post is a sponsored/promoted item. */
  isSponsored: z.boolean().optional(),
  /** Optional tribe poll attached to the post. */
  poll: PostPollSchema.optional(),
  /** Indicates if the user opted to show this pulse on the local map. */
  showOnMap: z.boolean().optional(),
  /** The Firestore document ID for this pulse. */
  firestoreId: z.string().optional(),
});

/**
 * Type definition for a Post.
 */
export type Post = z.infer<typeof PostSchema>;

/**
 * Zod schema defining a social connection (follower/following relationship).
 */
export const ConnectionSchema = z.object({
  /** The unique ID of the connection. */
  id: z.number(),
  /** The ID of the entity that is following. */
  followerId: z.string(),
  /** The type of the entity that is following. */
  followerType: z.enum(['USER', 'BUSINESS']),
  /** The ID of the entity being followed. */
  followingId: z.string(),
  /** The type of the entity being followed. */
  followingType: z.enum(['USER', 'BUSINESS']),
  /** Timestamp indicating when the connection was created. */
  createdAt: z.any().optional(),
});

/**
 * Type definition for a Connection.
 */
export type Connection = z.infer<typeof ConnectionSchema>;

/**
 * Zod schema defining an Ephemeral Story (24-hour TTL).
 */
export const StorySchema = z.object({
  id: z.string(),
  authorId: z.string(),
  authorType: z.enum(['USER', 'BUSINESS']),
  authorName: z.string(),
  authorHandle: z.string().optional(),
  authorImage: z.string().optional(),
  mediaUrl: z.string(),
  mediaType: z.enum(['image', 'video']),
  caption: z.string().optional(),
  createdAt: z.string(),
  expiresAt: z.string(),
  viewCount: z.number().default(0),
});

/**
 * Type definition for a Story.
 */
export type Story = z.infer<typeof StorySchema>;

