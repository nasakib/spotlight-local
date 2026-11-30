'use server';

import { createHash } from 'crypto';
import { z } from 'zod';
import { getAdminFirestore } from '@/lib/firebase-server';
import { COLLECTIONS } from '@/lib/collections';
import { createOrUpdateUser } from '@/services/server/firestore';

type FirebaseUser = {
  uid: string;
  displayName: string | null;
  email: string | null;
  photoURL: string | null;
  isAnonymous: boolean;
  emailVerified?: boolean;
};

export async function handleUserCreation(user: FirebaseUser): Promise<{ success: boolean; error?: string; }> {
  try {
    await createOrUpdateUser(user);
    return { success: true };
  } catch (e) {
    console.error('Failed to create or update user profile on the server:', e);
    return { success: false, error: "Failed to create or update user profile on the server." };
  }
}

const UpdatePreferencesSchema = z.object({
  userId: z.string().min(1),
  preferences: z.object({
    hasSeenNewFeatureAlert_202407: z.boolean(),
  }),
});

export async function updateUserPreferences(
  idToken: string,
  userId: string,
  preferences: { hasSeenNewFeatureAlert_202407: boolean }
): Promise<{ success: boolean; error?: string }> {
  try {
    const { assertUser } = await import('@/lib/server-auth');
    await assertUser(idToken, userId);
  } catch {
    return { success: false, error: 'Unauthorized' };
  }

  const validated = UpdatePreferencesSchema.safeParse({ userId, preferences });
  if (!validated.success) {
    return { success: false, error: 'Invalid input.' };
  }

  try {
    const db = await getAdminFirestore();
    const userRef = db.collection(COLLECTIONS.USERS).doc(userId);
    await userRef.set({ preferences }, { merge: true });
    return { success: true };
  } catch (e) {
    console.error('Failed to update preferences:', e);
    return { success: false, error: 'Failed to update preferences.' };
  }
}

const PrepareEmailSignupSchema = z.object({
  username: z
    .string()
    .trim()
    .min(3, 'Username must be at least 3 characters.')
    .max(24, 'Username must be 24 characters or fewer.')
    .regex(/^[a-zA-Z0-9_]+$/, 'Username can only include letters, numbers, and underscores.'),
  email: z.string().trim().email('Please enter a valid email address.'),
});

export async function prepareEmailPasswordSignup(input: {
  username: string;
  email: string;
}): Promise<{ success: boolean; normalizedUsername?: string; normalizedEmail?: string; error?: string }> {
  const parsed = PrepareEmailSignupSchema.safeParse(input);
  if (!parsed.success) {
    const msg = parsed.error.issues[0]?.message || 'Invalid signup input.';
    return { success: false, error: msg };
  }

  const normalizedUsername = parsed.data.username.toLowerCase();
  const normalizedEmail = parsed.data.email.toLowerCase();

  try {
    const db = await getAdminFirestore();

    const [usernameSnap, emailSnap] = await Promise.all([
      db.collection(COLLECTIONS.USERS).where('username', '==', normalizedUsername).limit(1).get(),
      db.collection(COLLECTIONS.USERS).where('emailHash', '==', createHash('sha256').update(normalizedEmail).digest('hex')).limit(1).get(),
    ]);

    if (!usernameSnap.empty) {
      return { success: false, error: 'That username is already taken.' };
    }

    if (!emailSnap.empty) {
      return { success: false, error: 'That email is already associated with an account.' };
    }

    return {
      success: true,
      normalizedUsername,
      normalizedEmail,
    };
  } catch (e) {
    console.error('Failed to prepare email/password signup:', e);
    return { success: false, error: 'Unable to prepare signup right now. Please try again.' };
  }
}

export async function checkBreachedPasswordAction(password: string): Promise<{
  success: boolean;
  breached?: boolean;
  count?: number;
  error?: string;
}> {
  if (!password || password.length < 8) {
    return { success: true, breached: false, count: 0 };
  }

  try {
    const hash = createHash('sha1').update(password, 'utf8').digest('hex').toUpperCase();
    const prefix = hash.slice(0, 5);
    const suffix = hash.slice(5);

    const res = await fetch(`https://api.pwnedpasswords.com/range/${prefix}`, {
      method: 'GET',
      headers: {
        'Add-Padding': 'true',
      },
      cache: 'no-store',
    });

    if (!res.ok) {
      return { success: false, error: 'Unable to check password safety.' };
    }

    const body = await res.text();
    const lines = body.split('\n');
    for (const line of lines) {
      const [candidateSuffix, count] = line.trim().split(':');
      if (candidateSuffix?.toUpperCase() === suffix) {
        return {
          success: true,
          breached: true,
          count: Number.parseInt(count || '0', 10) || 0,
        };
      }
    }

    return { success: true, breached: false, count: 0 };
  } catch (error) {
    console.error('Failed breached-password check:', error);
    return { success: false, error: 'Unable to check password safety.' };
  }
}

