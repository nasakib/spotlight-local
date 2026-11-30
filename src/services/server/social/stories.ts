'use server';

import { getAdminFirestore } from '@/lib/firebase-server';
import { sanitizeForFirestore } from '@/shared/utils/firestore';
import { COLLECTIONS } from '@/lib/collections';
import { FieldValue } from 'firebase-admin/firestore';
import type { Story } from '@/lib/types';

/**
 * Creates a new ephemeral story.
 */
export async function createStory(
  authorId: string,
  authorType: 'USER' | 'BUSINESS',
  authorName: string,
  mediaUrl: string,
  mediaType: 'image' | 'video',
  caption?: string,
  authorHandle?: string,
  authorImage?: string
): Promise<string> {
  const db = await getAdminFirestore();

  if (!mediaUrl) {
    throw new Error('Stories must contain media (image or video).');
  }

  // Set expiration to 24 hours from now
  const now = Date.now();
  const expiresAt = new Date(now + 24 * 60 * 60 * 1000).toISOString();
  const createdAt = new Date(now).toISOString();

  const newStoryRef = db.collection(COLLECTIONS.SOCIAL_STORIES).doc();

  const storyData: Omit<Story, 'id'> = {
    authorId,
    authorType,
    authorName,
    authorHandle,
    authorImage,
    mediaUrl,
    mediaType,
    caption,
    createdAt,
    expiresAt,
    viewCount: 0,
  };

  await newStoryRef.set(sanitizeForFirestore(storyData));
  return newStoryRef.id;
}

/**
 * Fetches all active stories (where expiresAt > now), grouped by author.
 */
export async function getActiveStories(): Promise<Story[]> {
  const db = await getAdminFirestore();
  const now = new Date().toISOString();

  // Note: Requires a composite index if we sort by createdAt while filtering by expiresAt, 
  // but for now we fetch valid stories and sort them in-memory since active stories volume is manageable.
  const snapshot = await db
    .collection(COLLECTIONS.SOCIAL_STORIES)
    .where('expiresAt', '>', now)
    .get();

  const stories: Story[] = snapshot.docs.map((doc) => ({
    id: doc.id,
    ...(doc.data() as Omit<Story, 'id'>),
  }));

  // Sort by newest first
  return stories.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
}

/**
 * Increments the view count for a specific story.
 */
export async function viewStory(storyId: string): Promise<void> {
  const db = await getAdminFirestore();
  const storyRef = db.collection(COLLECTIONS.SOCIAL_STORIES).doc(storyId);
  
  await storyRef.update({
    viewCount: FieldValue.increment(1)
  });
}

/**
 * Deletes a story manually before it expires.
 */
export async function deleteStory(storyId: string, requestingUserId: string): Promise<void> {
  const db = await getAdminFirestore();
  const storyRef = db.collection(COLLECTIONS.SOCIAL_STORIES).doc(storyId);
  const snap = await storyRef.get();

  if (!snap.exists) {
    throw new Error('Story not found.');
  }

  const story = snap.data() as Story;
  
  // Verify ownership
  if (story.authorId !== requestingUserId) {
    throw new Error('Unauthorized to delete this story.');
  }

  await storyRef.delete();
}

