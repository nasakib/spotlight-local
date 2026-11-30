'use server';

import { authedAction } from '@/lib/authed-action';
import { assertActorAccess } from '@/lib/server-auth';
import { friendlyError } from '@/shared/utils/friendly-error';

import {
  createPost,
  getPulse,
  getFollowingPulse,
  getLocalPulse,
  getPostsByCity,
  getTribePosts,
  votePost,
  voteOnPoll,
  addComment,
  repostPost,
  getComments,
  getActorPosts,
  updatePost,
  deletePost,
  updateComment,
  deleteComment,
  getTrendingPosts,
  searchPosts,
} from '@/services/server/social';
import type { SearchFilters } from '@/services/server/vector/search';
import type { Post, PostPoll } from '@/lib/types';

export async function createPostAction(
  idToken: string,
  content: string,
  authorId: string,
  authorType: 'USER' | 'BUSINESS',
  tribeId?: string,
  googlePlaceId?: string,
  locationName?: string,
  planId?: string,
  mediaUrls?: string[],
  mediaType?: 'image' | 'video' | 'audio' | 'none',
  latitude?: number,
  longitude?: number,
  city?: string,
  state?: string,
  showOnMap?: boolean,
  poll?: PostPoll,
  locationPrecision?: 'general' | 'precise'
) {
  try {
    const decoded = await assertActorAccess(idToken, authorId, authorType);
    
    const authorUserId = authorType === 'USER' ? authorId : undefined;
    const authorBusinessPageId = authorType === 'BUSINESS' ? authorId : undefined;

    await createPost(
      content, authorUserId, authorBusinessPageId, tribeId,
      googlePlaceId, locationName, planId,
      mediaUrls, mediaType, latitude, longitude, city, state, showOnMap, poll, decoded.uid, locationPrecision
    );
    return { success: true };
  } catch (e: unknown) {
    return { error: friendlyError(e, 'Failed to create post. Please try again.') };
  }
}

export async function updatePostAction(idToken: string, userId: string, postId: string, content: string) {
  try {
    await assertActorAccess(idToken, userId);
    await updatePost(postId, content);
    return { success: true };
  } catch (e: unknown) {
    return { error: friendlyError(e, 'Failed to update post.') };
  }
}

export async function deletePostAction(idToken: string, postId: string, userId: string) {
  try {
    const decoded = await assertActorAccess(idToken, userId);
    await deletePost(postId, userId, decoded.uid);
    return { success: true };
  } catch (e: unknown) {
    return { error: friendlyError(e, 'Failed to delete post.') };
  }
}

export async function getPulseAction(
  limit: number = 20,
  followingUserId?: string,
  cursor?: string
): Promise<{ posts?: Post[]; nextCursor?: string | null; error?: string }> {
  try {
    const result = followingUserId
      ? await getFollowingPulse(followingUserId, limit, cursor)
      : await getPulse(limit, cursor);
    return { posts: result.posts, nextCursor: result.nextCursor };
  } catch (e: unknown) {
    return { error: friendlyError(e, 'Failed to load your pulse. Please try refreshing.') };
  }
}

export async function getLocalPulseAction(
  lat: number,
  lng: number,
  radiusMiles: number = 5,
  limit: number = 30,
  cursor?: string
): Promise<{ posts?: Post[]; nextCursor?: string | null; error?: string }> {
  try {
    const result = await getLocalPulse(lat, lng, radiusMiles, limit, cursor);
    return { posts: result.posts, nextCursor: result.nextCursor };
  } catch (e: unknown) {
    return { error: friendlyError(e, 'Failed to load nearby posts.') };
  }
}

export async function getPostsByCityAction(
  city: string,
  state: string,
  limit: number = 20
): Promise<{ posts?: Post[]; error?: string }> {
  try {
    const posts = await getPostsByCity(city, state, limit);
    return { posts };
  } catch (e: unknown) {
    return { error: friendlyError(e, 'Failed to load posts for this city.') };
  }
}

export async function getTribePostsAction(
  tribeId: string,
  limit: number = 30
): Promise<{ posts?: Post[]; error?: string }> {
  try {
    const posts = await getTribePosts(tribeId, limit);
    return { posts };
  } catch (e: unknown) {
    return { error: friendlyError(e, 'Failed to load tribe posts.') };
  }
}

export async function getActorPostsAction(
  actorId: string,
  actorType: 'USER' | 'BUSINESS',
  limit: number = 20
): Promise<{ posts?: Post[]; error?: string }> {
  try {
    const posts = await getActorPosts(actorId, actorType, limit);
    return { posts };
  } catch (e: unknown) {
    return { error: friendlyError(e, 'Failed to load posts.') };
  }
}

export async function votePostAction(idToken: string, postId: string, userId: string, voteType: 'up' | 'down') {
  try {
    const { assertUser } = await import('@/lib/server-auth');
    await assertUser(idToken, userId);
    await votePost(postId, userId, voteType);
    return { success: true };
  } catch (e: unknown) {
    return { error: friendlyError(e, 'Failed to register your vote.') };
  }
}

export const voteOnPollAction = authedAction(
  async (
    userId: string,
    postId: string,
    optionIndex: number
  ): Promise<{ votes?: Record<string, number>; selectedOptionIndex?: number; error?: string }> => {
    try {
      const result = await voteOnPoll(postId, userId, optionIndex);
      return {
        votes: result.votes,
        selectedOptionIndex: result.selectedOptionIndex,
      };
    } catch (e: unknown) {
      return { error: friendlyError(e, 'Failed to record your poll vote.') };
    }
  }
);

export async function repostPostAction(
  idToken: string,
  postId: string,
  authorId: string,
  authorType: 'USER' | 'BUSINESS'
) {
  try {
    await assertActorAccess(idToken, authorId, authorType);
    const authorUserId = authorType === 'USER' ? authorId : undefined;
    const authorBusinessPageId = authorType === 'BUSINESS' ? authorId : undefined;

    await repostPost(postId, authorUserId, authorBusinessPageId);
    return { success: true };
  } catch (e: unknown) {
    return { error: friendlyError(e, 'Failed to repost.') };
  }
}

export async function addCommentAction(
  idToken: string,
  postId: string,
  content: string,
  authorId: string,
  authorType: 'USER' | 'BUSINESS',
  planId?: string,
  parentId?: string,
  mediaUrls?: string[],
  mediaType?: 'image' | 'video' | 'audio' | 'none',
  latitude?: number,
  longitude?: number,
  city?: string,
  state?: string,
  googlePlaceId?: string,
  locationName?: string
) {
  try {
    await assertActorAccess(idToken, authorId, authorType);
    const authorUserId = authorType === 'USER' ? authorId : undefined;
    const authorBusinessPageId = authorType === 'BUSINESS' ? authorId : undefined;

    const comment = await addComment(
      postId, content, authorUserId, authorBusinessPageId, planId, parentId,
      mediaUrls, mediaType, latitude, longitude, city, state, googlePlaceId, locationName
    );
    return { success: true, comment };
  } catch (e: unknown) {
    return { error: friendlyError(e, 'Failed to add your comment. Please try again.') };
  }
}

export async function updateCommentAction(idToken: string, userId: string, postId: string, commentId: string, content: string) {
  try {
    await assertActorAccess(idToken, userId);
    await updateComment(postId, commentId, content);
    return { success: true };
  } catch (e: unknown) {
    return { error: friendlyError(e, 'Failed to update comment.') };
  }
}

export async function deleteCommentAction(idToken: string, postId: string, commentId: string, userId: string) {
  try {
    const decoded = await assertActorAccess(idToken, userId);
    await deleteComment(postId, commentId, userId, decoded.uid);
    return { success: true };
  } catch (e: unknown) {
    return { error: friendlyError(e, 'Failed to delete comment.') };
  }
}

export async function getCommentsAction(postId: string) {
  try {
    const comments = await getComments(postId);
    return { comments };
  } catch (e: unknown) {
    return { error: friendlyError(e, 'Failed to load comments.') };
  }
}

export async function getTrendingPostsAction(
  limit: number = 10
): Promise<{ posts?: Post[]; error?: string }> {
  try {
    const posts = await getTrendingPosts(limit);
    return { posts };
  } catch (e: unknown) {
    return { error: friendlyError(e, 'Failed to load trending posts.') };
  }
}

export async function searchPostsAction(
  query: string,
  limit: number = 20,
  filters?: Pick<SearchFilters, 'latitude' | 'longitude' | 'radiusMiles'>,
): Promise<{ posts?: Post[]; error?: string }> {
  try {
    const posts = await searchPosts(query, limit, filters);
    return { posts };
  } catch (e: unknown) {
    return { error: friendlyError(e, 'Search failed. Please try a different query.') };
  }
}

export async function getPostAction(postId: string): Promise<{ post?: Post; error?: string }> {
  try {
    const { getPost } = await import('@/services/server/social/posts-queries');
    const post = await getPost(postId);
    if (!post) return { error: 'Post not found.' };
    return { post };
  } catch (e: unknown) {
    return { error: friendlyError(e, 'Failed to load this pulse.') };
  }
}

export async function getActorRepliesAction(
  actorId: string,
  actorType: 'USER' | 'BUSINESS',
  limit: number = 20
) {
  try {
    const { getCommentsByAuthor } = await import('@/services/server/social/posts-queries');
    const replies = await getCommentsByAuthor(actorId, actorType, limit);
    return { replies };
  } catch (e: unknown) {
    return { error: friendlyError(e, 'Failed to load replies.') };
  }
}

export async function getActorMediaPostsAction(
  actorId: string,
  actorType: 'USER' | 'BUSINESS',
  limit: number = 30
): Promise<{ posts?: Post[]; error?: string }> {
  try {
    const { getActorMediaPosts } = await import('@/services/server/social/posts-queries');
    const posts = await getActorMediaPosts(actorId, actorType, limit);
    return { posts };
  } catch (e: unknown) {
    return { error: friendlyError(e, 'Failed to load media pulses.') };
  }
}

