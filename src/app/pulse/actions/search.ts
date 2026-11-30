'use server';

import { searchPlaces } from '@/services/server/places';
import { searchUsers } from '@/services/server/social';
import type { UserSearchResult } from '@/services/server/social';

export async function searchPlacesAction(query: string) {
  try {
    const results = await searchPlaces(query);
    return { results };
  } catch (e: unknown) {
    return { error: e instanceof Error ? e.message : 'Failed to search places.' };
  }
}

export async function searchUsersAction(query: string): Promise<{ users?: UserSearchResult[]; error?: string }> {
  try {
    const users = await searchUsers(query);
    return JSON.parse(JSON.stringify({ users }));
  } catch (e: unknown) {
    return { error: e instanceof Error ? e.message : 'Failed to search users.' };
  }
}

