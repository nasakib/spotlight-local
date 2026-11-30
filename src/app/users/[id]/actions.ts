'use server';

import { z } from 'zod';
import { getAdminFirestore } from '@/lib/firebase-server';
import { COLLECTIONS } from '@/lib/collections';
import {
  normalizeProfileTheme,
  PROFILE_THEME_PRESET_VALUES,
  PROFILE_THEME_CONTRAST_VALUES,
  PROFILE_POST_SURFACE_VALUES,
  PROFILE_AVATAR_STYLE_VALUES,
  PROFILE_THEME_PATTERN_VALUES,
  type ProfileThemeSettings,
} from '@/shared/theme/profile-theme';

const HexColorSchema = z.union([
  z.literal(''),
  z.string().regex(/^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/),
]);

const UpdateBannerSchema = z.object({
  userId: z.string().min(1),
  bannerURL: z.string().url(),
});

const ProfileThemeSchema = z.object({
  preset: z.enum(PROFILE_THEME_PRESET_VALUES),
  contrast: z.enum(PROFILE_THEME_CONTRAST_VALUES),
  postSurface: z.enum(PROFILE_POST_SURFACE_VALUES),
  avatarStyle: z.enum(PROFILE_AVATAR_STYLE_VALUES),
  pattern: z.enum(PROFILE_THEME_PATTERN_VALUES),
  cardColor: HexColorSchema,
  accentColor: HexColorSchema,
  fontColor: HexColorSchema,
});

const UpdateThemeSchema = z.object({
  userId: z.string().min(1),
  profileTheme: ProfileThemeSchema,
});

export async function updateUserBannerAction(
  userId: string,
  bannerURL: string
): Promise<{ success: boolean; error?: string }> {
  const validated = UpdateBannerSchema.safeParse({ userId, bannerURL });
  if (!validated.success) {
    return { success: false, error: 'Invalid banner data.' };
  }

  try {
    const db = await getAdminFirestore();
    await db.collection(COLLECTIONS.USERS).doc(userId).set(
      { bannerURL: validated.data.bannerURL },
      { merge: true }
    );
    return { success: true };
  } catch (e) {
    console.error('Failed to update user banner:', e);
    return { success: false, error: 'Failed to update profile banner.' };
  }
}

export async function updateUserThemeAction(
  userId: string,
  profileTheme: Partial<ProfileThemeSettings>
): Promise<{ success: boolean; error?: string }> {
  const normalized = normalizeProfileTheme(profileTheme);
  const validated = UpdateThemeSchema.safeParse({ userId, profileTheme: normalized });

  if (!validated.success) {
    return { success: false, error: 'Invalid profile theme settings.' };
  }

  try {
    const db = await getAdminFirestore();
    await db.collection(COLLECTIONS.USERS).doc(userId).set(
      { profileTheme: validated.data.profileTheme },
      { merge: true }
    );
    return { success: true };
  } catch (e) {
    console.error('Failed to update user theme:', e);
    return { success: false, error: 'Failed to save profile theme.' };
  }
}

const UpdateVisibilitySchema = z.object({
  userId: z.string().min(1),
  isPrivate: z.boolean(),
});

export async function updateUserVisibilityAction(
  userId: string,
  isPrivate: boolean
): Promise<{ success: boolean; error?: string }> {
  const validated = UpdateVisibilitySchema.safeParse({ userId, isPrivate });
  if (!validated.success) {
    return { success: false, error: 'Invalid visibility data.' };
  }

  try {
    const db = await getAdminFirestore();
    await db.collection(COLLECTIONS.USERS).doc(userId).set(
      { isPrivate: validated.data.isPrivate },
      { merge: true }
    );
    return { success: true };
  } catch (e) {
    console.error('Failed to update user visibility:', e);
    return { success: false, error: 'Failed to update visibility.' };
  }
}

const UpdateStatusSchema = z.object({
  userId: z.string().min(1),
  statusMessage: z.string().max(100),
});

export async function updateUserStatusAction(
  userId: string,
  statusMessage: string
): Promise<{ success: boolean; error?: string }> {
  const validated = UpdateStatusSchema.safeParse({ userId, statusMessage });
  if (!validated.success) {
    return { success: false, error: 'Invalid status data.' };
  }

  try {
    const db = await getAdminFirestore();
    await db.collection(COLLECTIONS.USERS).doc(userId).set(
      {
        statusMessage: validated.data.statusMessage,
        statusUpdatedAt: new Date().toISOString(),
        statusExpiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000), // TTL policy target
      },
      { merge: true }
    );
    return { success: true };
  } catch (e) {
    console.error('Failed to update user status:', e);
    return { success: false, error: 'Failed to update status.' };
  }
}

export async function getUserTodayPlanSummaryAction(
  userId: string
): Promise<{ title?: string; summary?: string; planId?: string; error?: string }> {
  try {
    // 1. Try public plans first (plans the user has proposed)
    try {
      const { getPlansByActorId } = await import('@/services/server/firestore/public-plans');
      const publicPlans = await getPlansByActorId(userId);
      if (publicPlans && publicPlans.length > 0) {
        const latest = publicPlans[0];
        return {
          title: latest.publicTitle || 'Untitled Plan',
          summary: latest.summary || undefined,
          planId: latest.id,
        };
      }
    } catch (e) {
      console.error('getUserTodayPlanSummaryAction: public plans query failed:', e);
      // Fall through to saved plans
    }

    // 2. Fall back to personal saved plans (from Daily Planner)
    try {
      const { getSavedPlans } = await import('@/services/server/firestore/conditional-plans');
      const savedPlans = await getSavedPlans(userId);
      if (savedPlans && savedPlans.length > 0) {
        const latest = savedPlans[0];
        return {
          title: latest.title || 'Untitled Plan',
          summary: latest.description || undefined,
          planId: latest.id,
        };
      }
    } catch (e) {
      console.error('getUserTodayPlanSummaryAction: saved plans query failed:', e);
    }

    return {};
  } catch (e) {
    console.error('Failed to fetch today plan summary:', e);
    return { error: 'Failed to fetch plan summary.' };
  }
}

const UpdateBasicInfoSchema = z.object({
  userId: z.string().min(1),
  name: z.string().min(2).max(50),
  username: z.string().min(3).max(30).regex(/^[a-zA-Z0-9_]+$/),
  bio: z.string().max(200).optional(),
  location: z.string().max(50).optional(),
});

export async function updateUserBasicInfoAction(
  userId: string,
  data: { name: string; username: string; bio?: string; location?: string }
): Promise<{ success: boolean; error?: string }> {
  const validated = UpdateBasicInfoSchema.safeParse({ userId, ...data });
  if (!validated.success) {
    return { success: false, error: 'Invalid profile information. Username must be alphanumeric.' };
  }

  try {
    const db = await getAdminFirestore();
    
    // Check if username is taken by someone else
    const usersWithUsername = await db.collection(COLLECTIONS.USERS)
      .where('username', '==', validated.data.username)
      .get();
      
    const isTaken = !usersWithUsername.empty && usersWithUsername.docs[0].id !== userId;
    if (isTaken) {
      return { success: false, error: 'Username is already taken.' };
    }

    await db.collection(COLLECTIONS.USERS).doc(userId).set(
      {
        name: validated.data.name,
        username: validated.data.username,
        bio: validated.data.bio || null,
        location: validated.data.location || null,
        updatedAt: new Date().toISOString()
      },
      { merge: true }
    );
    return { success: true };
  } catch (e) {
    console.error('Failed to update user basic info:', e);
    return { success: false, error: 'Failed to update profile.' };
  }
}

const UpdateAvatarSchema = z.object({
  userId: z.string().min(1),
  photoURL: z.string().url(),
});

export async function updateUserAvatarAction(
  userId: string,
  photoURL: string
): Promise<{ success: boolean; error?: string }> {
  const validated = UpdateAvatarSchema.safeParse({ userId, photoURL });
  if (!validated.success) {
    return { success: false, error: 'Invalid avatar data.' };
  }

  try {
    const db = await getAdminFirestore();
    await db.collection(COLLECTIONS.USERS).doc(userId).set(
      { photoURL: validated.data.photoURL, updatedAt: new Date().toISOString() },
      { merge: true }
    );
    return { success: true };
  } catch (e) {
    console.error('Failed to update user avatar:', e);
    return { success: false, error: 'Failed to update profile picture.' };
  }
}

