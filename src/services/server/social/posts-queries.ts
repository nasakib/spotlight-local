'use server';

import geohash from 'ngeohash';

import { getAdminFirestore } from '@/lib/firebase-server';
import { COLLECTIONS, SUBCOLLECTIONS } from '@/lib/collections';
import { serializeTimestamp, hashToNumericId, chunkArray } from '@/services/server/db-helpers';
import { decryptMessageContent, isEncryptedContent } from '@/shared/utils/message-crypto';
import { batchGetUsers, batchGetBusinesses } from './users';
import { calculateGeohash, getDistanceInMeters } from '@/services/server/geohash';
import type { Post, PostComment } from '@/lib/types';

interface RawPostData {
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
  locationPrecision?: 'general' | 'precise';
  poll?: Post['poll'];
  showOnMap?: boolean;
  hidden?: boolean;
  quarantined?: boolean;
  commentsLocked?: boolean;
}

function isVisiblePost(post: RawPostData): boolean {
  return !post.hidden && !post.quarantined;
}

/**
 * Common logic to enrich posts with author profile data.
 */
async function enrichPostsWithAuthors(db: FirebaseFirestore.Firestore, rawPosts: RawPostData[]): Promise<Post[]> {
  const visiblePosts = rawPosts.filter(isVisiblePost);
  const userIds = new Set<string>();
  const businessIds = new Set<string>();

  visiblePosts.forEach((p) => {
    // Fallback support for older schemas
    const uId = p.authorUserId || p.userId || p.authorId;
    if (uId) userIds.add(uId);
    if (p.authorBusinessPageId) businessIds.add(p.authorBusinessPageId);
  });

  const userProfiles = await batchGetUsers(db, Array.from(userIds));
  const businessProfiles = await batchGetBusinesses(db, Array.from(businessIds));

  return visiblePosts.map((p) => {
    // Fallback support for older schemas
    const uId = p.authorUserId || p.userId || p.authorId;
    const user = uId ? userProfiles.get(uId) : null;
    const business = p.authorBusinessPageId ? businessProfiles.get(p.authorBusinessPageId) : null;

    return {
      id: hashToNumericId(p.id),
      content: p.content || '',
      createdAt: serializeTimestamp(p.createdAt) || new Date().toISOString(),
      authorId: uId || p.authorBusinessPageId || '',
      authorType: (uId ? 'USER' : 'BUSINESS') as 'USER' | 'BUSINESS',
      authorName: user?.name || user?.username || business?.name || 'Unknown',
      authorHandle: user?.username || business?.username,
      authorImage: user?.photoURL || undefined,
      authorAuthTier: user?.authTier || business?.authTier || 0,
      upvoteCount: p.upvoteCount || 0,
      downvoteCount: p.downvoteCount || 0,
      commentCount: p.commentCount || 0,
      repostCount: p.repostCount || 0,
      tribeId: p.tribeId || undefined,
      googlePlaceId: p.googlePlaceId || undefined,
      locationName: p.locationName || undefined,
      planId: p.planId || undefined,
      mediaUrls: p.mediaUrls || undefined,
      mediaType: (p.mediaType as 'image' | 'video' | 'audio' | 'none') || 'none',
      latitude: p.latitude || undefined,
      longitude: p.longitude || undefined,
      city: p.city || undefined,
      state: p.state || undefined,
      locationPrecision: p.locationPrecision || undefined,
      poll: p.poll || undefined,
      showOnMap: p.showOnMap || undefined,
      firestoreId: p.id,
    } as Post;
  });
}

/**
 * Fetches the tribe pulse (all posts, sorted by recency).
 * Supports cursor-based pagination.
 */
export async function getPulse(
  limit: number = 20,
  cursor?: string
): Promise<{ posts: Post[]; nextCursor: string | null }> {
  const db = await getAdminFirestore();

  try {
    let postsQuery = db
      .collection(COLLECTIONS.SOCIAL_POSTS)
      .orderBy('createdAt', 'desc') as FirebaseFirestore.Query;

    if (cursor) {
      postsQuery = postsQuery.startAfter(new Date(cursor));
    }

    postsQuery = postsQuery.limit(limit);
    const querySnapshot = await postsQuery.get();

    if (querySnapshot.empty) {
      return { posts: [], nextCursor: null };
    }

    const rawPosts = querySnapshot.docs.map((doc) => ({ id: doc.id, ...doc.data() } as RawPostData));
    const posts = await enrichPostsWithAuthors(db, rawPosts);

    const lastDoc = querySnapshot.docs[querySnapshot.docs.length - 1];
    const nextCursor = querySnapshot.docs.length === limit
      ? serializeTimestamp(lastDoc.data().createdAt) || null
      : null;

    return { posts, nextCursor };
  } catch (error) {
    console.error('[Social] Error fetching pulse:', error);
    return { posts: [], nextCursor: null };
  }
}

/**
 * Fetches a personalized pulse of posts from users/businesses
 * that the given user follows. Supports cursor-based pagination.
 */
export async function getFollowingPulse(
  userId: string,
  limit: number = 20,
  cursor?: string
): Promise<{ posts: Post[]; nextCursor: string | null }> {
  const db = await getAdminFirestore();

  try {
    // 1. Get who this user follows
    const connectionsSnap = await db
      .collection(COLLECTIONS.CONNECTIONS)
      .where('followerId', '==', userId)
      .get();

    if (connectionsSnap.empty) return { posts: [], nextCursor: null };

    const followingUserIds: string[] = [];
    const followingBusinessIds: string[] = [];

    connectionsSnap.docs.forEach((doc) => {
      const d = doc.data();
      if (d.followingType === 'USER' && d.followingId) followingUserIds.push(d.followingId);
      if (d.followingType === 'BUSINESS' && d.followingId) followingBusinessIds.push(d.followingId);
    });

    // 2. Query posts from followed users (chunked for Firestore 'in' limit)
    const allRawPosts: RawPostData[] = [];

    const userChunks = chunkArray(followingUserIds);
    for (const chunk of userChunks) {
      const snap = await db
        .collection(COLLECTIONS.SOCIAL_POSTS)
        .where('authorUserId', 'in', chunk)
        .orderBy('createdAt', 'desc')
        .limit(limit)
        .get();
      snap.docs.forEach((doc) => allRawPosts.push({ id: doc.id, ...doc.data() } as RawPostData));
    }

    // 3. Query posts from followed businesses
    const bizChunks = chunkArray(followingBusinessIds);
    for (const chunk of bizChunks) {
      const snap = await db
        .collection(COLLECTIONS.SOCIAL_POSTS)
        .where('authorBusinessPageId', 'in', chunk)
        .orderBy('createdAt', 'desc')
        .limit(limit)
        .get();
      snap.docs.forEach((doc) => allRawPosts.push({ id: doc.id, ...doc.data() } as RawPostData));
    }

    // 4. Deduplicate, sort, limit
    const seen = new Set<string>();
    const uniquePosts = allRawPosts.filter((p) => {
      if (seen.has(p.id)) return false;
      seen.add(p.id);
      return true;
    });

    uniquePosts.sort((a, b) => {
      const dateA = serializeTimestamp(a.createdAt) || '';
      const dateB = serializeTimestamp(b.createdAt) || '';
      return dateB.localeCompare(dateA);
    });

    // Apply cursor filter
    let filtered = uniquePosts;
    if (cursor) {
      const cursorDate = new Date(cursor);
      filtered = uniquePosts.filter(p => {
        const postDate = serializeTimestamp(p.createdAt);
        return postDate ? new Date(postDate) < cursorDate : false;
      });
    }

    const paged = filtered.slice(0, limit);
    const posts = await enrichPostsWithAuthors(db, paged);

    const nextCursor = paged.length === limit && paged.length > 0
      ? serializeTimestamp(paged[paged.length - 1].createdAt) || null
      : null;

    return { posts, nextCursor };
  } catch (error) {
    console.error('[Social] Error fetching following pulse:', error);
    return { posts: [], nextCursor: null };
  }
}

/** Miles to meters conversion */
const MILES_TO_METERS = 1609.34;

function getGeohashPrecisionForRadius(radiusMiles: number): number {
  if (radiusMiles <= 0.5) return 7;
  if (radiusMiles <= 2) return 6;
  if (radiusMiles <= 8) return 5;
  if (radiusMiles <= 25) return 4;
  return 3;
}

function getGeohashRangesForRadius(lat: number, lng: number, radiusMiles: number) {
  const safeRadiusMiles = Math.max(radiusMiles, 0.25);
  const latDelta = safeRadiusMiles / 69;
  const lngDelta = safeRadiusMiles / Math.max(Math.cos((lat * Math.PI) / 180) * 69.172, 0.01);
  const precision = getGeohashPrecisionForRadius(safeRadiusMiles);

  const minLat = Math.max(-90, lat - latDelta);
  const maxLat = Math.min(90, lat + latDelta);
  const minLng = Math.max(-180, lng - lngDelta);
  const maxLng = Math.min(180, lng + lngDelta);

  return Array.from(new Set(geohash.bboxes(minLat, minLng, maxLat, maxLng, precision))).map((prefix) => ({
    start: prefix,
    end: `${prefix}~`,
  }));
}

/**
 * Fetches posts near a given coordinate, filtered by radius.
 * Posts are sorted by recency.
 */
export async function getLocalPulse(
  lat: number,
  lng: number,
  radiusMiles: number = 5,
  limit: number = 30,
  cursor?: string
): Promise<{ posts: Post[]; nextCursor: string | null }> {
  const db = await getAdminFirestore();

  try {
    const precision = getGeohashPrecisionForRadius(radiusMiles);
    const centerHash = calculateGeohash(lat, lng, precision);
    const geohashRanges = getGeohashRangesForRadius(lat, lng, radiusMiles);
    const queryLimit = Math.max(limit * 2, 24);

    const allRawPosts: RawPostData[] = [];

    for (const range of geohashRanges) {
      const snap = await db
        .collection(COLLECTIONS.SOCIAL_POSTS)
        .where('geohash', '>=', range.start)
        .where('geohash', '<=', range.end)
        .orderBy('geohash')
        .orderBy('createdAt', 'desc')
        .limit(queryLimit)
        .get();
      snap.docs.forEach((doc) => allRawPosts.push({ id: doc.id, ...doc.data() } as RawPostData));
    }

    // Deduplicate
    const seen = new Set<string>();
    const uniquePosts = allRawPosts.filter((p) => {
      if (seen.has(p.id)) return false;
      seen.add(p.id);
      return true;
    });

    // Distance filter
    const radiusMeters = radiusMiles * MILES_TO_METERS;
    const nearbyPosts = uniquePosts.filter((p) => {
      if (p.latitude == null || p.longitude == null) return false;
      const dist = getDistanceInMeters(lat, lng, p.latitude, p.longitude);
      return dist <= radiusMeters;
    });

    // Sort by recency
    nearbyPosts.sort((a, b) => {
      const dateA = serializeTimestamp(a.createdAt) || '';
      const dateB = serializeTimestamp(b.createdAt) || '';
      return dateB.localeCompare(dateA);
    });

    // Apply cursor filter
    let filtered = nearbyPosts;
    if (cursor) {
      const cursorDate = new Date(cursor);
      filtered = nearbyPosts.filter(p => {
        const postDate = serializeTimestamp(p.createdAt);
        return postDate ? new Date(postDate) < cursorDate : false;
      });
    }

    const paged = filtered.slice(0, limit);
    const enrichedPosts = await enrichPostsWithAuthors(db, paged);

    // Cold Start Fallback: If pulse is empty and no cursor (first page), inject a welcome message
    if (enrichedPosts.length === 0 && !cursor) {
      enrichedPosts.push({
        id: hashToNumericId(`welcome_${centerHash}`),
        content: "Welcome to Spotlight Local! Your neighborhood pulse is currently quiet. Be the first to post about local events, business updates, or tribe initiatives. The AI Concierge is active and ready to help you discover the area.",
        createdAt: new Date().toISOString(),
        authorId: 'AI_CONCIERGE',
        authorType: 'BUSINESS',
        authorName: 'AI Concierge',
        authorHandle: 'spotlight_ai',
        authorImage: undefined,
        authorAuthTier: 3,
        upvoteCount: 0,
        downvoteCount: 0,
        commentCount: 0,
        repostCount: 0,
        mediaType: 'none',
        firestoreId: 'welcome_placeholder'
      } as Post);
    }

    const nextCursor = paged.length === limit && paged.length > 0
      ? serializeTimestamp(paged[paged.length - 1].createdAt) || null
      : null;

    return { posts: enrichedPosts, nextCursor };
  } catch (error) {
    console.error('[Social] Error fetching local pulse:', error);
    return { posts: [], nextCursor: null };
  }
}

/**
 * Fetches posts by city/state for the "zoom in" feature.
 * Allows users to browse public posts from any city.
 */
export async function getPostsByCity(
  city: string,
  state: string,
  limit: number = 20
): Promise<Post[]> {
  const db = await getAdminFirestore();

  try {
    const snap = await db
      .collection(COLLECTIONS.SOCIAL_POSTS)
      .where('city', '==', city)
      .where('state', '==', state)
      .orderBy('createdAt', 'desc')
      .limit(limit)
      .get();

    if (snap.empty) return [];

    const rawPosts = snap.docs.map((doc) => ({ id: doc.id, ...doc.data() } as RawPostData));
    return await enrichPostsWithAuthors(db, rawPosts);
  } catch (error) {
    console.error(`[Social] Error fetching posts for ${city}, ${state}:`, error);
    return [];
  }
}

/**
 * Fetches posts for a specific user or business.
 */
export async function getActorPosts(
  actorId: string,
  actorType: 'USER' | 'BUSINESS',
  limit: number = 20
): Promise<Post[]> {
  const db = await getAdminFirestore();
  const field = actorType === 'USER' ? 'authorUserId' : 'authorBusinessPageId';

  try {
    const querySnapshot = await db
      .collection(COLLECTIONS.SOCIAL_POSTS)
      .where(field, '==', actorId)
      .limit(limit * 2)
      .get();

    const rawPosts = querySnapshot.docs.map((doc) => ({ id: doc.id, ...doc.data() } as RawPostData));
    
    rawPosts.sort((a, b) => {
      const dateA = new Date(serializeTimestamp(a.createdAt) || 0).getTime();
      const dateB = new Date(serializeTimestamp(b.createdAt) || 0).getTime();
      return dateB - dateA;
    });

    return await enrichPostsWithAuthors(db, rawPosts.slice(0, limit));
  } catch (e) {
    console.error(`[Social] Error fetching actor ${actorId} posts:`, e);
    return [];
  }
}

/**
 * Gets comments for a pulse.
 */
export async function getComments(postId: string): Promise<PostComment[]> {
  const db = await getAdminFirestore();
  if (!postId) return [];

  try {
    let querySnapshot: FirebaseFirestore.QuerySnapshot;

    // Try ordered query first; if the index is missing Firestore will throw,
    // so fall back to an unordered fetch.
    try {
      querySnapshot = await db
        .collection(COLLECTIONS.SOCIAL_POSTS)
        .doc(postId)
        .collection(SUBCOLLECTIONS.COMMENTS || 'comments')
        .orderBy('createdAt', 'asc')
        .get();
    } catch (indexError) {
      console.warn('[Social] orderBy index may be missing for comments, falling back to unordered fetch:', indexError);
      querySnapshot = await db
        .collection(COLLECTIONS.SOCIAL_POSTS)
        .doc(postId)
        .collection(SUBCOLLECTIONS.COMMENTS || 'comments')
        .get();
    }

    if (querySnapshot.empty) return [];

    const userIds = new Set<string>();
    const businessIds = new Set<string>();

    interface RawCommentData {
      id: string;
      authorUserId?: string;
      authorBusinessPageId?: string;
      userId?: string; // Fallback for older schemas
      authorId?: string; // Fallback for older schemas
      content?: string;
      createdAt?: unknown;
      planId?: string;
      parentId?: string;
      mediaUrls?: string[];
      mediaType?: string;
      locationName?: string;
      googlePlaceId?: string;
      latitude?: number;
      longitude?: number;
      city?: string;
      state?: string;
    }

    const rawComments = querySnapshot.docs.map((doc) => {
      const data = doc.data();
      // Fallback support for older schemas
      const uId = data.authorUserId || data.userId || data.authorId;
      if (uId) userIds.add(uId);
      if (data.authorBusinessPageId) businessIds.add(data.authorBusinessPageId);
      return { id: doc.id, ...data, authorUserId: uId } as RawCommentData;
    });

    const userProfiles = await batchGetUsers(db, Array.from(userIds));
    const businessProfiles = await batchGetBusinesses(db, Array.from(businessIds));

    const comments = rawComments.map((c) => {
      const user = c.authorUserId ? userProfiles.get(c.authorUserId) : null;
      const business = c.authorBusinessPageId ? businessProfiles.get(c.authorBusinessPageId) : null;

      return {
        id: c.id,
        content: c.content || '',
        postId: postId,
        authorId: (c.authorUserId || c.authorBusinessPageId || '') as string,
        authorType: (c.authorUserId ? 'USER' : 'BUSINESS') as 'USER' | 'BUSINESS',
        authorName: user?.name || user?.username || business?.name || 'Unknown',
        authorHandle: user?.username || business?.username,
        authorAuthTier: user?.authTier ?? business?.authTier,
        authorImage: user?.photoURL || undefined,
        createdAt: serializeTimestamp(c.createdAt) || new Date().toISOString(),
        planId: (c.planId || undefined) as string | undefined,
        parentId: c.parentId || undefined,
        mediaUrls: c.mediaUrls && c.mediaUrls.length > 0 ? c.mediaUrls : undefined,
        mediaType: (c.mediaType as 'image' | 'video' | 'audio' | 'none') || 'none',
        locationName: c.locationName || undefined,
        googlePlaceId: c.googlePlaceId || undefined,
        latitude: c.latitude,
        longitude: c.longitude,
        city: c.city || undefined,
        state: c.state || undefined,
      } as PostComment;
    });

    // Sort by createdAt in case we used the unordered fallback
    comments.sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime());

    return comments;
  } catch (e) {
    console.error(`[Social] Error fetching comments for post ${postId}:`, e);
    return [];
  }
}

/**
 * Fetches a single post by ID.
 */
export async function getPost(postId: string): Promise<Post | null> {
  const db = await getAdminFirestore();

  try {
    const doc = await db.collection(COLLECTIONS.SOCIAL_POSTS).doc(postId).get();
    if (!doc.exists) return null;

    const rawPost = { id: doc.id, ...doc.data() } as RawPostData;
    const enriched = await enrichPostsWithAuthors(db, [rawPost]);
    return enriched[0] || null;
  } catch (error) {
    console.error(`[Social] Error fetching post ${postId}:`, error);
    return null;
  }
}

/**
 * Fetches comments authored by a specific user/business across all posts.
 * Uses two strategies:
 * 1. Try collectionGroup query (requires Firestore index)
 * 2. Fallback: fetch user's posts, then scan comments on each
 */
export async function getCommentsByAuthor(
  authorId: string,
  authorType: 'USER' | 'BUSINESS',
  limit: number = 20
): Promise<(PostComment & { postId: string })[]> {
  const db = await getAdminFirestore();
  const field = authorType === 'USER' ? 'authorUserId' : 'authorBusinessPageId';

  // Strategy 1: Try collectionGroup (fast, but requires index)
  try {
    const snap = await db
      .collectionGroup(SUBCOLLECTIONS.COMMENTS || 'comments')
      .where(field, '==', authorId)
      .limit(limit)
      .get();

    if (!snap.empty) {
      return processRawComments(db, snap.docs);
    }
  } catch (e) {
    console.warn('[Social] collectionGroup query failed (index may be missing), using fallback:', e);
  }

  // Strategy 2: Fallback — get user's own posts, then fetch comments from those
  try {
    const postField = authorType === 'USER' ? 'authorUserId' : 'authorBusinessPageId';
    const postsSnap = await db
      .collection(COLLECTIONS.SOCIAL_POSTS)
      .where(postField, '==', authorId)
      .limit(20) // Limit strictly to prevent runaway reads if index fails
      .get();

    const allCommentDocs: FirebaseFirestore.QueryDocumentSnapshot[] = [];

    for (const doc of postsSnap.docs) {
      try {
        const commentsSnap = await db
          .collection(COLLECTIONS.SOCIAL_POSTS)
          .doc(doc.id)
          .collection(SUBCOLLECTIONS.COMMENTS || 'comments')
          .where(field, '==', authorId)
          .limit(limit)
          .get();
        
        commentsSnap.docs.forEach(c => allCommentDocs.push(c));
      } catch {
        // Skip posts that error
      }
      
      if (allCommentDocs.length >= limit) break;
    }

    if (allCommentDocs.length === 0) return [];
    return processRawComments(db, allCommentDocs.slice(0, limit));
  } catch (e) {
    console.error(`[Social] Error fetching comments by author ${authorId}:`, e);
    return [];
  }
}

/**
 * Process raw comment documents into PostComment objects.
 */
async function processRawComments(
  db: FirebaseFirestore.Firestore,
  docs: FirebaseFirestore.QueryDocumentSnapshot[]
): Promise<(PostComment & { postId: string })[]> {
  const userIds = new Set<string>();
  const businessIds = new Set<string>();

  interface RawReplyData {
    id: string;
    postId: string;
    authorUserId?: string;
    authorBusinessPageId?: string;
    userId?: string; // Fallback for older schemas
    authorId?: string; // Fallback for older schemas
    content?: string;
    createdAt?: unknown;
    planId?: string;
    parentId?: string;
  }

  const rawComments: RawReplyData[] = docs.map((doc) => {
    const data = doc.data();
    // Fallback support for older schemas
    const uId = data.authorUserId || data.userId || data.authorId;
    if (uId) userIds.add(uId);
    if (data.authorBusinessPageId) businessIds.add(data.authorBusinessPageId);
    const postId = doc.ref.parent.parent?.id || '';
    return { id: doc.id, postId, ...data, authorUserId: uId } as RawReplyData;
  });

  const userProfiles = await batchGetUsers(db, Array.from(userIds));
  const businessProfiles = await batchGetBusinesses(db, Array.from(businessIds));

  const comments = rawComments.map((c) => {
    const user = c.authorUserId ? userProfiles.get(c.authorUserId) : null;
    const business = c.authorBusinessPageId ? businessProfiles.get(c.authorBusinessPageId) : null;

    return {
      id: c.id,
      postId: c.postId,
      content: c.content || '',
      authorId: c.authorUserId || c.authorBusinessPageId || '',
      authorType: (c.authorUserId ? 'USER' : 'BUSINESS') as 'USER' | 'BUSINESS',
      authorName: user?.name || user?.username || business?.name || 'Unknown',
      authorHandle: user?.username || business?.username,
      authorImage: user?.photoURL || undefined,
      authorAuthTier: user?.authTier || business?.authTier || 0,
      createdAt: serializeTimestamp(c.createdAt) || new Date().toISOString(),
      planId: c.planId || undefined,
      parentId: c.parentId || undefined,
    } as PostComment & { postId: string };
  });

  // Sort by recency
  comments.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

  return comments;
}

/**
 * Fetches posts with media by a specific user/business (for profile media tab).
 */
export async function getActorMediaPosts(
  actorId: string,
  actorType: 'USER' | 'BUSINESS',
  limit: number = 30
): Promise<Post[]> {
  // Reuse getActorPosts and filter client-side since Firestore
  // doesn't support != queries on arrays efficiently
  const allPosts = await getActorPosts(actorId, actorType, limit * 2);
  return allPosts.filter((p) => p.mediaUrls && p.mediaUrls.length > 0).slice(0, limit);
}

/**
 * Fetches posts associated with a specific tribe.
 */
export async function getTribePosts(
  tribeId: string,
  limitNum: number = 30
): Promise<Post[]> {
  const db = await getAdminFirestore();

  try {
    const postsQuery = db
      .collection(COLLECTIONS.SOCIAL_POSTS)
      .where('tribeId', '==', tribeId)
      .orderBy('createdAt', 'desc')
      .limit(limitNum);

    const snapshot = await postsQuery.get();

    const rawPosts = snapshot.docs
      .map((doc) => ({ id: doc.id, ...doc.data() } as RawPostData))
      .filter(isVisiblePost);

    const posts = await enrichPostsWithAuthors(db, rawPosts);

    await Promise.all(
      posts.map(async (post) => {
        if (post.content && isEncryptedContent(post.content)) {
          post.content = await decryptMessageContent(post.content);
        }
      })
    );

    return posts;
  } catch (error) {
    console.error('Error fetching tribe posts:', error);
    return [];
  }
}

