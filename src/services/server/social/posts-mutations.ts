'use server';

import { getAdminFirestore } from '@/lib/firebase-server';
import { sanitizeForFirestore } from '@/shared/utils/firestore';
import { COLLECTIONS, SUBCOLLECTIONS } from '@/lib/collections';
import { batchGetUsers } from './users';
import { FieldValue } from 'firebase-admin/firestore';
import { calculateGeohash } from '@/services/server/geohash';
import { createNotification } from './notifications';
import { awardReputation } from './gamification';
import type { PostComment, PostPoll } from '@/lib/types';
import {
  canUseLocationFeature,
  getIdentityRequirementCopy,
  getLocationFeatureGateCopy,
  hasPublicIdentity,
} from '@/features/location-sharing/model';
import { getUserLocationSharingSnapshot } from '@/features/location-sharing/server';
import { indexSocialPostForSearch, removeSocialPostFromSearch } from '@/services/server/vector/index-post';

/**
 * Creates a new post in Firestore.
 */
export async function createPost(
  content: string,
  authorUserId?: string,
  authorBusinessPageId?: string,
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
  authUserId?: string,
  locationPrecision?: 'general' | 'precise'
) {
  const db = await getAdminFirestore();

  if (!content || content.trim().length === 0) {
    throw new Error('Post content is required.');
  }
  if (!authorUserId && !authorBusinessPageId) {
    throw new Error('A pulse must have an author (user or business).');
  }
  if (showOnMap && (latitude == null || longitude == null)) {
    throw new Error('Map pulses need a valid location before they can be published.');
  }

  let authUserLocationSnapshot = null;
  if (showOnMap && authUserId) {
    authUserLocationSnapshot = await getUserLocationSharingSnapshot(db, authUserId);
    if (!canUseLocationFeature(authUserLocationSnapshot.locationMode)) {
      const locationCopy = getLocationFeatureGateCopy('map-posts');
      throw new Error(`${locationCopy.title} ${locationCopy.description}`);
    }
  }

  if (showOnMap && authorUserId) {
    const authorLocationSnapshot = authUserId === authorUserId && authUserLocationSnapshot
      ? authUserLocationSnapshot
      : await getUserLocationSharingSnapshot(db, authorUserId);

    if (!hasPublicIdentity(authorLocationSnapshot.identityLabel)) {
      const identityCopy = getIdentityRequirementCopy('map-posts');
      throw new Error(`${identityCopy.title} ${identityCopy.description}`);
    }
  }

  // Compute geohash if coordinates are provided
  const geohash = (latitude != null && longitude != null)
    ? calculateGeohash(latitude, longitude)
    : null;

  let normalizedPoll: PostPoll | null = null;
  if (poll) {
    const normalizedOptions = poll.options
      .map((option) => option.trim())
      .filter(Boolean)
      .slice(0, 4);

    if (normalizedOptions.length < 2) {
      throw new Error('Polls need at least two options.');
    }

    normalizedPoll = {
      question: poll.question.trim(),
      options: normalizedOptions,
      votes: Object.fromEntries(
        normalizedOptions.map((_, index) => [
          String(index),
          typeof poll.votes[String(index)] === 'number' ? poll.votes[String(index)] : 0,
        ])
      ),
    };
  }

  // Progressive Rate Limiting: cooldown scales with daily post volume
  // 1st post: 1min, 2nd: 5min, 3rd: 30min, 4th: 2hr, 5th+: 24hr
  const actorField = authorUserId ? 'authorUserId' : 'authorBusinessPageId';
  const actorId = authorUserId || authorBusinessPageId;
  const COOLDOWN_TIERS_MS = [
    60 * 1000,           // 1 minute  (after 0 posts today)
    5 * 60 * 1000,       // 5 minutes (after 1 post today)
    30 * 60 * 1000,      // 30 minutes (after 2 posts today)
    2 * 60 * 60 * 1000,  // 2 hours   (after 3 posts today)
    24 * 60 * 60 * 1000, // 24 hours  (after 4+ posts today)
  ];
  const TWENTY_FOUR_HOURS_AGO = new Date(Date.now() - 24 * 60 * 60 * 1000);
  
  if (actorId) {
    try {
      const recentPosts = await db.collection(COLLECTIONS.SOCIAL_POSTS)
        .where(actorField, '==', actorId)
        .where('createdAt', '>=', TWENTY_FOUR_HOURS_AGO)
        .orderBy('createdAt', 'desc')
        .limit(10)
        .get();

      const postCountToday = recentPosts.size;
      const tierIndex = Math.min(postCountToday, COOLDOWN_TIERS_MS.length - 1);
      const cooldownMs = COOLDOWN_TIERS_MS[tierIndex];

      if (postCountToday > 0) {
        const lastPostTime = recentPosts.docs[0].data().createdAt?.toDate?.() || new Date(0);
        const elapsed = Date.now() - lastPostTime.getTime();
        if (elapsed < cooldownMs) {
          const remaining = Math.ceil((cooldownMs - elapsed) / 60000);
          const unit = remaining >= 60 ? `${Math.ceil(remaining / 60)} hour(s)` : `${remaining} minute(s)`;
          throw new Error(`Slow down! You can post again in ~${unit}. Go enjoy your plans in the meantime! 🌅`);
        }
      }
    } catch (rateLimitError: unknown) {
      if (rateLimitError instanceof Error && (rateLimitError.message.includes('Slow down') || rateLimitError.message.includes('Rate limit'))) {
        throw rateLimitError;
      }
      console.warn('[createPost] Rate-limit check skipped due to query error:', rateLimitError);
    }
  }

  const postData = sanitizeForFirestore({
    content: content.trim(),
    authorUserId: authorUserId || null,
    authorBusinessPageId: authorBusinessPageId || null,
    tribeId: tribeId || null,
    googlePlaceId: googlePlaceId || null,
    locationName: locationName || null,
    planId: planId || null,
    mediaUrls: mediaUrls && mediaUrls.length > 0 ? mediaUrls : null,
    mediaType: mediaType || 'none',
    latitude: latitude ?? null,
    longitude: longitude ?? null,
    geohash: geohash,
    city: city || null,
    state: state || null,
    locationPrecision: locationPrecision || null,
    showOnMap: showOnMap || false,
    poll: normalizedPoll,
    upvoteCount: 0,
    downvoteCount: 0,
    commentCount: 0,
    repostCount: 0,
    createdAt: FieldValue.serverTimestamp(),
  });

  const docRef = await db.collection(COLLECTIONS.SOCIAL_POSTS).add(postData);

  // Make the post searchable immediately (the Cloud Function trigger is not deployed).
  await indexSocialPostForSearch(docRef.id, {
    content: content.trim(),
    latitude: latitude ?? null,
    longitude: longitude ?? null,
    showOnMap: showOnMap || false,
    city: city || null,
    state: state || null,
    geohash,
  }).catch(() => { /* already logged inside */ });

  // If posting to a tribe, also increment its post count
  if (tribeId) {
    await db.collection(COLLECTIONS.TRIBES).doc(tribeId).update({
      postCount: FieldValue.increment(1),
      updatedAt: FieldValue.serverTimestamp(),
    }).catch(() => {
      // Tribe might not exist yet, that's ok
    });
  }

  // Gamification: Award points for creating a pulse
  if (authorUserId) {
    awardReputation(authorUserId, 10).catch(console.error);
  }

  return { id: docRef.id };
}

/**
 * Updates an existing post.
 */
export async function updatePost(postId: string, content: string): Promise<void> {
  const db = await getAdminFirestore();
  if (!postId || !content?.trim()) throw new Error('Post ID and content are required.');

  await db.collection(COLLECTIONS.SOCIAL_POSTS).doc(postId).update({
    content: content.trim(),
    updatedAt: FieldValue.serverTimestamp(),
  });
}

/**
 * Deletes a pulse. Only the owner or an admin can perform this action.
 */
export async function deletePost(postId: string, actorId?: string, authUserId?: string): Promise<void> {
  const db = await getAdminFirestore();
  if (!postId) throw new Error('Post ID is required.');

  const postRef = db.collection(COLLECTIONS.SOCIAL_POSTS).doc(postId);
  const postDoc = await postRef.get();

  if (!postDoc.exists) return;

  const data = postDoc.data();
  // Fallback support for older schemas
  const authorId = data?.authorUserId || data?.userId || data?.authorId || data?.authorBusinessPageId;
  const tribeId = data?.tribeId;

  // Permission Check
  if (actorId || authUserId) {
    let isAdmin = false;
    const userSnap = authUserId
      ? await db.collection(COLLECTIONS.USERS).doc(authUserId).get()
      : null;
    if (userSnap?.exists) {
      const userData = userSnap.data();
      const { isAdminUsername } = await import('@/lib/admin');
      isAdmin = userData?.authTier === 3 || isAdminUsername(userData?.username);
    }

    if (!isAdmin && actorId && authorId !== actorId) {
      throw new Error('Unauthorized: Only the owner or an admin can delete this pulse.');
    }
  }

  const batch = db.batch();
  batch.delete(postRef);

  // If it belonged to a tribe, decrement its post count
  if (tribeId) {
    batch.update(db.collection(COLLECTIONS.TRIBES).doc(tribeId), {
      postCount: FieldValue.increment(-1),
      updatedAt: FieldValue.serverTimestamp(),
    });
  }

  await batch.commit();

  // Keep the vector index in sync with deletions.
  await removeSocialPostFromSearch(postId);
}

/**
 * Votes on a pulse.
 */
export async function votePost(postId: string, userId: string, voteType: 'up' | 'down') {
  const db = await getAdminFirestore();
  if (!postId || !userId) throw new Error('Post ID and User ID are required.');

  const voteRef = db.collection(COLLECTIONS.SOCIAL_POSTS).doc(postId).collection('votes').doc(userId);
  const voteSnap = await voteRef.get();

  const batch = db.batch();
  let upvoteIncrement = 0;
  let downvoteIncrement = 0;

  if (voteSnap.exists) {
    const currentVote = voteSnap.data()?.type;
    if (currentVote === voteType) {
      // Toggle off the vote
      batch.delete(voteRef);
      if (voteType === 'up') upvoteIncrement = -1;
      else downvoteIncrement = -1;
    } else {
      // Switch vote
      batch.set(voteRef, { userId, type: voteType, updatedAt: FieldValue.serverTimestamp() }, { merge: true });
      if (voteType === 'up') {
        upvoteIncrement = 1;
        downvoteIncrement = -1;
      } else {
        upvoteIncrement = -1;
        downvoteIncrement = 1;
      }
    }
  } else {
    // New vote
    batch.set(voteRef, { userId, type: voteType, createdAt: FieldValue.serverTimestamp() });
    if (voteType === 'up') upvoteIncrement = 1;
    else downvoteIncrement = 1;
  }

  const updates: Record<string, FieldValue> = {};
  if (upvoteIncrement !== 0) updates.upvoteCount = FieldValue.increment(upvoteIncrement);
  if (downvoteIncrement !== 0) updates.downvoteCount = FieldValue.increment(downvoteIncrement);

  if (Object.keys(updates).length > 0) {
    batch.update(db.collection(COLLECTIONS.SOCIAL_POSTS).doc(postId), updates);
  }

  await batch.commit();

  // Fire notification if it's an upvote (non-blocking)
  if (voteType === 'up' && upvoteIncrement > 0) {
    const postDoc = await db.collection(COLLECTIONS.SOCIAL_POSTS).doc(postId).get();
    const postData = postDoc.data();
    // Fallback support for older schemas
    const recipientId = postData?.authorUserId || postData?.userId || postData?.authorId || postData?.authorBusinessPageId;
    if (recipientId && recipientId !== userId) {
      // Gamification: Award points to the author for receiving an upvote
      awardReputation(recipientId, 2).catch(console.error);

      const userProfiles = await batchGetUsers(db, [userId]);
      const actorName = userProfiles.get(userId)?.name || 'Someone';
      createNotification(
        recipientId, 'like', userId, actorName,
        `${actorName} upvoted your pulse`,
        postId, 'post',
        userProfiles.get(userId)?.photoURL
      ).catch(() => {});
    }
  }
}

export async function voteOnPoll(
  postId: string,
  userId: string,
  optionIndex: number
): Promise<{ votes: Record<string, number>; selectedOptionIndex: number }> {
  const db = await getAdminFirestore();
  if (!postId || !userId) {
    throw new Error('Post ID and User ID are required.');
  }

  const postRef = db.collection(COLLECTIONS.SOCIAL_POSTS).doc(postId);
  const pollVoteRef = postRef.collection('pollVotes').doc(userId);

  return db.runTransaction(async (transaction) => {
    const [postSnapshot, pollVoteSnapshot] = await Promise.all([
      transaction.get(postRef),
      transaction.get(pollVoteRef),
    ]);

    if (!postSnapshot.exists) {
      throw new Error('Post not found.');
    }

    const postData = postSnapshot.data();
    const poll = postData?.poll as PostPoll | undefined;

    if (!poll || !Array.isArray(poll.options) || typeof poll.votes !== 'object') {
      throw new Error('This pulse does not have a poll.');
    }

    if (optionIndex < 0 || optionIndex >= poll.options.length) {
      throw new Error('Invalid poll option.');
    }

    const nextVotes = Object.fromEntries(
      poll.options.map((_, index) => [String(index), Number(poll.votes[String(index)] || 0)])
    ) as Record<string, number>;

    const selectedOptionKey = String(optionIndex);
    const previousOptionIndex = pollVoteSnapshot.data()?.optionIndex as number | undefined;
    const previousOptionKey = typeof previousOptionIndex === 'number' ? String(previousOptionIndex) : undefined;

    if (previousOptionKey === selectedOptionKey) {
      return { votes: nextVotes, selectedOptionIndex: optionIndex };
    }

    const updates: Record<string, unknown> = {
      [`poll.votes.${selectedOptionKey}`]: FieldValue.increment(1),
      updatedAt: FieldValue.serverTimestamp(),
    };

    nextVotes[selectedOptionKey] = (nextVotes[selectedOptionKey] || 0) + 1;

    if (previousOptionKey && previousOptionKey in nextVotes) {
      updates[`poll.votes.${previousOptionKey}`] = FieldValue.increment(-1);
      nextVotes[previousOptionKey] = Math.max(0, (nextVotes[previousOptionKey] || 0) - 1);
    }

    transaction.update(postRef, updates as FirebaseFirestore.UpdateData<FirebaseFirestore.DocumentData>);
    transaction.set(
      pollVoteRef,
      {
        userId,
        optionIndex,
        updatedAt: FieldValue.serverTimestamp(),
      },
      { merge: true }
    );

    return { votes: nextVotes, selectedOptionIndex: optionIndex };
  });
}

/**
 * Reposts a pulse.
 */
export async function repostPost(postId: string, userId?: string, businessPageId?: string) {
  const db = await getAdminFirestore();
  if (!postId) throw new Error('Post ID is required.');

  const repostData = sanitizeForFirestore({
    postId,
    userId: userId || null,
    businessPageId: businessPageId || null,
    createdAt: FieldValue.serverTimestamp(),
  });

  const batch = db.batch();
  const repostRef = db.collection(COLLECTIONS.SOCIAL_POSTS).doc(postId).collection(SUBCOLLECTIONS.REPOSTS || 'reposts').doc();
  batch.set(repostRef, repostData);
  batch.update(db.collection(COLLECTIONS.SOCIAL_POSTS).doc(postId), {
    repostCount: FieldValue.increment(1),
  });
  await batch.commit();

  // Fire notification (non-blocking)
  const actorId = userId || businessPageId;
  if (actorId) {
    const postDoc = await db.collection(COLLECTIONS.SOCIAL_POSTS).doc(postId).get();
    const postData = postDoc.data();
    // Fallback support for older schemas
    const recipientId = postData?.authorUserId || postData?.userId || postData?.authorId || postData?.authorBusinessPageId;
    if (recipientId) {
      const userProfiles = await batchGetUsers(db, [actorId]);
      const actorName = userProfiles.get(actorId)?.name || 'Someone';
      createNotification(
        recipientId, 'repost', actorId, actorName,
        `${actorName} reposted your pulse`,
        postId, 'post',
        userProfiles.get(actorId)?.photoURL
      ).catch(() => {});
    }
  }
}

/**
 * Adds a comment to a pulse.
 */
export async function addComment(
  postId: string,
  content: string,
  authorUserId?: string,
  authorBusinessPageId?: string,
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
): Promise<PostComment> {
  const db = await getAdminFirestore();
  if (!postId || !content?.trim()) throw new Error('Post ID and content are required.');

  const postSnap = await db.collection(COLLECTIONS.SOCIAL_POSTS).doc(postId).get();
  if (!postSnap.exists) throw new Error('Post not found.');

  const postData = postSnap.data();
  if (postData?.hidden || postData?.quarantined) {
    throw new Error('This pulse is not currently available for comments.');
  }
  if (postData?.commentsLocked) {
    throw new Error('Comments are locked for this pulse.');
  }

  const commentData = sanitizeForFirestore({
    content: content.trim(),
    postId,
    authorUserId: authorUserId || null,
    authorBusinessPageId: authorBusinessPageId || null,
    planId: planId || null,
    parentId: parentId || null,
    mediaUrls: mediaUrls || [],
    mediaType: mediaType || 'none',
    latitude: latitude ?? null,
    longitude: longitude ?? null,
    city: city || null,
    state: state || null,
    googlePlaceId: googlePlaceId || null,
    locationName: locationName || null,
    createdAt: FieldValue.serverTimestamp(),
  });

  const batch = db.batch();
  const commentRef = db.collection(COLLECTIONS.SOCIAL_POSTS).doc(postId).collection(SUBCOLLECTIONS.COMMENTS || 'comments').doc();
  batch.set(commentRef, commentData);
  batch.update(db.collection(COLLECTIONS.SOCIAL_POSTS).doc(postId), {
    commentCount: FieldValue.increment(1),
  });
  await batch.commit();

  return {
    id: commentRef.id,
    content: content.trim(),
    postId: postId,
    authorId: authorUserId || authorBusinessPageId || '',
    authorType: (authorUserId ? 'USER' : 'BUSINESS') as 'USER' | 'BUSINESS',
    authorName: 'You',
    createdAt: new Date().toISOString(),
    planId: planId,
    parentId: parentId,
    mediaUrls: mediaUrls || [],
    mediaType: mediaType || 'none',
    latitude,
    longitude,
    city,
    state,
    googlePlaceId,
    locationName,
  };
}

/**
 * Updates an existing comment.
 */
export async function updateComment(postId: string, commentId: string, content: string): Promise<void> {
  const db = await getAdminFirestore();
  if (!postId || !commentId || !content?.trim()) throw new Error('Post ID, Comment ID, and content are required.');

  await db
    .collection(COLLECTIONS.SOCIAL_POSTS)
    .doc(postId)
    .collection(SUBCOLLECTIONS.COMMENTS || 'comments')
    .doc(commentId)
    .update({
      content: content.trim(),
      updatedAt: FieldValue.serverTimestamp(),
    });
}

/**
 * Deletes a comment. Only the owner or an admin can perform this action.
 */
export async function deleteComment(postId: string, commentId: string, actorId?: string, authUserId?: string): Promise<void> {
  const db = await getAdminFirestore();
  if (!postId || !commentId) throw new Error('Post ID and Comment ID are required.');

  const commentRef = db.collection(COLLECTIONS.SOCIAL_POSTS).doc(postId).collection(SUBCOLLECTIONS.COMMENTS || 'comments').doc(commentId);
  const commentSnap = await commentRef.get();

  if (!commentSnap.exists) return;

  const data = commentSnap.data();
  // Fallback support for older schemas
  const authorId = data?.authorUserId || data?.userId || data?.authorId || data?.authorBusinessPageId;

  // Permission Check
  if (actorId || authUserId) {
    let isAdmin = false;
    const userSnap = authUserId
      ? await db.collection(COLLECTIONS.USERS).doc(authUserId).get()
      : null;
    if (userSnap?.exists) {
      const userData = userSnap.data();
      const { isAdminUsername } = await import('@/lib/admin');
      isAdmin = userData?.authTier === 3 || isAdminUsername(userData?.username);
    }

    if (!isAdmin && actorId && authorId !== actorId) {
      throw new Error('Unauthorized: Only the owner or an admin can delete this comment.');
    }
  }

  const batch = db.batch();
  batch.delete(commentRef);
  batch.update(db.collection(COLLECTIONS.SOCIAL_POSTS).doc(postId), {
    commentCount: FieldValue.increment(-1),
  });
  
  await batch.commit();
}

