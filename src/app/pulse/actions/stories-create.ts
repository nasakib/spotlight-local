'use server';

import { createStory, viewStory, deleteStory } from '@/services/server/social/stories';
import { getAdminAuth } from '@/lib/firebase-server';
import type { Story } from '@/lib/types';

interface CreateStoryInput {
  idToken: string;
  authorName: string;
  authorHandle?: string;
  authorImage?: string;
  mediaUrl: string;
  mediaType: 'image' | 'video';
  caption?: string;
}

export async function createStoryAction(
  input: CreateStoryInput
): Promise<{ success: boolean; storyId?: string; error?: string }> {
  try {
    const auth = await getAdminAuth();
    const decoded = await auth.verifyIdToken(input.idToken);
    if (!decoded?.uid) {
      return { success: false, error: 'Unauthorized' };
    }
    const id = await createStory(
      decoded.uid,
      'USER',
      input.authorName,
      input.mediaUrl,
      input.mediaType,
      input.caption,
      input.authorHandle,
      input.authorImage
    );
    return { success: true, storyId: id };
  } catch (error) {
    console.error('createStoryAction failed', error);
    return { success: false, error: error instanceof Error ? error.message : 'Unknown error' };
  }
}

export async function viewStoryAction(storyId: string): Promise<{ success: boolean }> {
  try {
    await viewStory(storyId);
    return { success: true };
  } catch (error) {
    console.error('viewStoryAction failed', error);
    return { success: false };
  }
}

export async function deleteStoryAction(
  idToken: string,
  storyId: string
): Promise<{ success: boolean; error?: string }> {
  try {
    const auth = await getAdminAuth();
    const decoded = await auth.verifyIdToken(idToken);
    if (!decoded?.uid) return { success: false, error: 'Unauthorized' };
    await deleteStory(storyId, decoded.uid);
    return { success: true };
  } catch (error) {
    return { success: false, error: error instanceof Error ? error.message : 'Unknown error' };
  }
}

export type { Story };

