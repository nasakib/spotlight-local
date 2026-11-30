'use server';

import { getAdminFirestore } from '@/lib/firebase-server';
import { COLLECTIONS } from '@/lib/collections';
import { serializeTimestamp, hashToNumericId } from '@/services/server/db-helpers';
import { batchGetUsers, batchGetBusinesses } from './users';
import type { Post } from '@/lib/types';
import { withCache } from '@/lib/cache';

function isVisiblePost(data: Record<string, unknown>): boolean {
  return data.hidden !== true && data.quarantined !== true;
}

// =================================================================
// TRENDING POSTS
// =================================================================

/**
 * Fetches trending posts from the last 24 hours, ranked by engagement.
 * Engagement score = likeCount + commentCount * 2 + repostCount * 3
 */
export async function getTrendingPosts(limit: number = 10): Promise<Post[]> {
  const db = await getAdminFirestore();

  return withCache('trending_posts', 5 * 60 * 1000, async () => {
    try {
      const oneDayAgo = new Date(Date.now() - 24 * 60 * 60 * 1000);

      // Fetch recent posts with any engagement
      const snap = await db
        .collection(COLLECTIONS.SOCIAL_POSTS)
        .where('createdAt', '>=', oneDayAgo)
        .orderBy('createdAt', 'desc')
        .limit(100) // Fetch a wider pool to rank from
        .get();

      if (snap.empty) return [];

      interface TrendingRawPost {
        id: string;
        authorUserId?: string;
        authorBusinessPageId?: string;
        userId?: string; // Fallback for older schemas
        authorId?: string; // Fallback for older schemas
        content?: string;
        createdAt?: unknown;
        upvoteCount?: number;
        downvoteCount?: number;
        commentCount?: number;
        repostCount?: number;
        tribeId?: string;
        googlePlaceId?: string;
        locationName?: string;
        planId?: string;
        mediaUrls?: string[];
        mediaType?: string;
        latitude?: number;
        longitude?: number;
        city?: string;
        state?: string;
        engagementScore?: number;
      }

      const rawPosts: TrendingRawPost[] = snap.docs
        .map((doc) => ({ id: doc.id, ...doc.data() } as TrendingRawPost))
        .filter((post) => isVisiblePost(post as unknown as Record<string, unknown>))
        .map((post) => {
          const upvotes = post.upvoteCount || 0;
          const downvotes = post.downvoteCount || 0;
          const comments = post.commentCount || 0;
          const reposts = post.repostCount || 0;
          return {
            ...post,
            engagementScore: (upvotes - downvotes) + comments * 2 + reposts * 3,
          };
        });

      // Sort by engagement score descending
      rawPosts.sort((a, b) => (b.engagementScore || 0) - (a.engagementScore || 0));

      const topPosts = rawPosts.slice(0, limit);

      // Enrich with author data
      const userIds = new Set<string>();
      const businessIds = new Set<string>();
      topPosts.forEach((p) => {
        // Fallback support for older schemas
        const uId = p.authorUserId || p.userId || p.authorId;
        if (uId) userIds.add(uId as string);
        if (p.authorBusinessPageId) businessIds.add(p.authorBusinessPageId);
      });

      const userProfiles = await batchGetUsers(db, Array.from(userIds));
      const businessProfiles = await batchGetBusinesses(db, Array.from(businessIds));

      return topPosts.map((p) => {
        // Fallback support for older schemas
        const uId = p.authorUserId || p.userId || p.authorId;
        const user = uId ? userProfiles.get(uId as string) : null;
        const business = p.authorBusinessPageId ? businessProfiles.get(p.authorBusinessPageId) : null;

        return {
          id: hashToNumericId(p.id),
          content: p.content || '',
          createdAt: serializeTimestamp(p.createdAt) || new Date().toISOString(),
          authorId: (uId || p.authorBusinessPageId || '') as string,
          authorType: (uId ? 'USER' : 'BUSINESS') as 'USER' | 'BUSINESS',
          authorName: user?.name || user?.username || business?.name || 'Unknown',
          authorHandle: user?.username || business?.username,
          authorAuthTier: user?.authTier ?? business?.authTier,
          authorImage: user?.photoURL || undefined,
          upvoteCount: p.upvoteCount || 0,
          downvoteCount: p.downvoteCount || 0,
          commentCount: p.commentCount || 0,
          repostCount: p.repostCount || 0,
          locationName: p.locationName || undefined,
          googlePlaceId: p.googlePlaceId || undefined,
          planId: p.planId || undefined,
          mediaUrls: p.mediaUrls || undefined,
          mediaType: (p.mediaType as 'image' | 'video' | 'none') || 'none',
          city: p.city || undefined,
          state: p.state || undefined,
          firestoreId: p.id,
        } as Post;
      });
    } catch (error) {
      console.error('[Social] Error fetching trending posts:', error);
      return [];
    }
  });
}

// =================================================================
// SEARCH POSTS
// =================================================================

import type { SearchFilters } from '../vector/search';
import { vectorSearch } from '../vector/search';
import { rerankSearchCandidates } from '../vector/rerank';

/**
 * Searches posts by semantic similarity using Pinecone vector search.
 */
export async function searchPosts(
  query: string,
  limit: number = 20,
  filters?: Pick<SearchFilters, 'latitude' | 'longitude' | 'radiusMiles'>,
): Promise<Post[]> {
  const db = await getAdminFirestore();

  if (!query || query.trim().length < 2) return [];

  try {
    const vectorResults = await vectorSearch(
      query,
      {
        type: 'post',
        latitude: filters?.latitude,
        longitude: filters?.longitude,
        radiusMiles: filters?.radiusMiles,
      },
      Math.max(limit * 3, 24),
    );
    
    if (vectorResults.length === 0) return [];

    const firestoreIds = vectorResults.map(r => r.firestoreId);

    // Fetch the matched documents from Firestore
    // Note: 'getAll' works with up to 100 DocumentReferences
    const docRefs = firestoreIds.map(id => db.collection(COLLECTIONS.SOCIAL_POSTS).doc(id));
    const snaps = await db.getAll(...docRefs);

    const rawPosts = snaps
      .filter(doc => doc.exists)
      .map(doc => ({ id: doc.id, ...doc.data() }))
      .filter((post) => isVisiblePost(post));

    if (rawPosts.length === 0) return [];

    // Enrich
    const userIds = new Set<string>();
    const businessIds = new Set<string>();
    rawPosts.forEach((p: Record<string, unknown>) => {
      // Fallback support for older schemas
      const uId = p.authorUserId || p.userId || p.authorId;
      if (uId) userIds.add(uId as string);
      if (p.authorBusinessPageId) businessIds.add(p.authorBusinessPageId as string);
    });

    const userProfiles = await batchGetUsers(db, Array.from(userIds));
    const businessProfiles = await batchGetBusinesses(db, Array.from(businessIds));

    // Map back to Post objects and preserve Pinecone order based on vector score
    const enrichedPostsMap = new Map<string, Post>();

    rawPosts.forEach((p: Record<string, unknown>) => {
      // Fallback support for older schemas
      const uId = p.authorUserId || p.userId || p.authorId;
      const user = uId ? userProfiles.get(uId as string) : null;
      const business = p.authorBusinessPageId ? businessProfiles.get(p.authorBusinessPageId as string) : null;

      enrichedPostsMap.set(p.id as string, {
        id: hashToNumericId(p.id as string),
        content: (p.content as string) || '',
        createdAt: serializeTimestamp(p.createdAt) || new Date().toISOString(),
        authorId: (uId || p.authorBusinessPageId || '') as string,
        authorType: (uId ? 'USER' : 'BUSINESS') as 'USER' | 'BUSINESS',
        authorName: user?.name || user?.username || business?.name || 'Unknown',
        authorHandle: user?.username || business?.username,
        authorAuthTier: user?.authTier ?? business?.authTier,
        authorImage: user?.photoURL || undefined,
        upvoteCount: (p.upvoteCount as number) || 0,
        downvoteCount: (p.downvoteCount as number) || 0,
        commentCount: (p.commentCount as number) || 0,
        repostCount: (p.repostCount as number) || 0,
        locationName: (p.locationName as string) || undefined,
        mediaUrls: (p.mediaUrls as string[]) || undefined,
        mediaType: ((p.mediaType as string) || 'none') as 'image' | 'video' | 'audio' | 'none',
        city: (p.city as string) || undefined,
        state: (p.state as string) || undefined,
        firestoreId: p.id as string,
      } as Post);
    });

    const vectorResultMap = new Map(vectorResults.map((result) => [result.firestoreId, result]));
    const rankedResults = rerankSearchCandidates(
      query,
      firestoreIds
        .map((id) => {
          const post = enrichedPostsMap.get(id);
          if (!post) {
            return null;
          }

          const vectorResult = vectorResultMap.get(id);
          return {
            firestoreId: id,
            vectorScore: vectorResult?.score,
            venue: post.locationName,
            authorName: post.authorName,
            content: post.content,
            createdAt: post.createdAt,
            latitude: post.latitude,
            longitude: post.longitude,
            authorAuthTier: post.authorAuthTier,
          };
        })
        .filter((candidate): candidate is NonNullable<typeof candidate> => candidate !== null),
      filters,
    );

    return rankedResults
      .map(({ firestoreId }) => enrichedPostsMap.get(firestoreId))
      .filter((p): p is Post => p !== undefined);

  } catch (error) {
    console.error('[Social] Error searching posts:', error);
    return [];
  }
}

