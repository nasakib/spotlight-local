'use server';

import { getActiveStories } from '@/services/server/social/stories';
import type { Story } from '@/lib/types';

export async function getActiveStoriesAction(): Promise<{ success: boolean; stories: Story[]; error?: string }> {
  try {
    const stories = await getActiveStories();
    return { success: true, stories };
  } catch (error) {
    console.error('Error fetching stories:', error);
    return { success: false, stories: [], error: error instanceof Error ? error.message : 'Unknown error' };
  }
}

