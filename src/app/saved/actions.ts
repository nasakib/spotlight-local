'use server';

import {
  getSavedSpotsByUserId,
  saveSpotForUser,
  deleteSavedSpotForUser,
} from '@/services/server/firestore/saved-spots';
import type { Establishment } from '@/lib/types';

// =================================================================
// SAVED SPOTS SERVER ACTIONS
// =================================================================

export async function getSavedSpotsAction(
  userId: string
): Promise<{ spots?: Establishment[]; error?: string }> {
  try {
    if (!userId) {
      return { error: 'User ID is required.' };
    }
    const spots = await getSavedSpotsByUserId(userId);
    return JSON.parse(JSON.stringify({ spots }));
  } catch (e) {
    console.error('Failed to get saved spots:', e);
    return { error: 'Failed to load saved spots.' };
  }
}

export async function saveSpotAction(
  idToken: string,
  userId: string,
  spot: Establishment
): Promise<{ success: boolean; error?: string }> {
  try {
    if (!userId) {
      return { success: false, error: 'User ID is required.' };
    }
    await saveSpotForUser(idToken, userId, spot);
    return JSON.parse(JSON.stringify({ success: true }));
  } catch (e) {
    console.error('Failed to save spot:', e);
    return { success: false, error: 'Failed to save spot.' };
  }
}

export async function deleteSavedSpotAction(
  idToken: string,
  userId: string,
  spotId: string
): Promise<{ success: boolean; error?: string }> {
  try {
    if (!userId) {
      return { success: false, error: 'User ID is required.' };
    }
    await deleteSavedSpotForUser(idToken, userId, spotId);
    return JSON.parse(JSON.stringify({ success: true }));
  } catch (e) {
    console.error('Failed to delete saved spot:', e);
    return { success: false, error: 'Failed to delete saved spot.' };
  }
}

