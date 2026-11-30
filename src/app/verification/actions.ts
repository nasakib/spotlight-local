'use server';

import { getAdminFirestore } from '@/lib/firebase-server';
import { COLLECTIONS } from '@/lib/collections';
import { revalidatePath } from 'next/cache';

/**
 * Updates a user's authentication tier.
 * In a real app, this would involve verifying documents, SSN, etc.
 */
export async function upgradeAuthTier(userId: string, targetTier: number) {
  const db = await getAdminFirestore();
  
  // Basic validation
  if (targetTier < 0 || targetTier > 3) {
    throw new Error('Invalid authentication tier.');
  }

  try {
    // Update Firestore user document
    await db.collection(COLLECTIONS.USERS).doc(userId).update({
      authTier: targetTier,
      updatedAt: new Date().toISOString(),
    });

    revalidatePath(`/users/${userId}`);
    revalidatePath('/pulse');
    
    return { success: true };
  } catch (error) {
    console.error('Error upgrading auth tier:', error);
    return { success: false, error: 'Failed to upgrade verification level.' };
  }
}

/**
 * Gets the current auth tier and verification status for a user.
 */
export async function getAuthTier(userId: string): Promise<{ tier: number; status: string | null }> {
  const db = await getAdminFirestore();
  const doc = await db.collection(COLLECTIONS.USERS).doc(userId).get();
  
  if (!doc.exists) return { tier: 0, status: null };
  const data = doc.data();
  return { 
    tier: data?.authTier || 0,
    status: data?.verificationStatus || null
  };
}

/**
 * Requests an upgrade to a specific auth tier.
 */
export async function requestVerificationAction(userId: string, targetTier: number): Promise<{ success: boolean; error?: string }> {
  try {
    const db = await getAdminFirestore();
    
    if (targetTier !== 3) {
      throw new Error('Only Level 3 verification can be explicitly requested.');
    }

    await db.collection(COLLECTIONS.USERS).doc(userId).update({
      verificationStatus: `pending_level_${targetTier}`,
      updatedAt: new Date().toISOString(),
    });

    revalidatePath(`/users/${userId}`);
    revalidatePath('/verification');
    
    return { success: true };
  } catch (error) {
    console.error('Error requesting verification:', error);
    return { success: false, error: 'Failed to submit verification request.' };
  }
}

function deriveAuthTier(verification: { emailVerified: boolean; phoneVerified: boolean }): number {
  if (verification.phoneVerified) return 2;
  if (verification.emailVerified) return 1;
  return 0;
}

export async function syncVerificationTierAction(
  userId: string,
  verification: { emailVerified: boolean; phoneVerified: boolean }
): Promise<{ success: boolean; tier?: number; error?: string }> {
  try {
    const db = await getAdminFirestore();
    const targetTier = deriveAuthTier(verification);

    await db.collection(COLLECTIONS.USERS).doc(userId).set(
      {
        authTier: targetTier,
        emailVerified: verification.emailVerified,
        phoneVerified: verification.phoneVerified,
        updatedAt: new Date().toISOString(),
      },
      { merge: true }
    );

    revalidatePath(`/users/${userId}`);
    revalidatePath('/verification');
    return { success: true, tier: targetTier };
  } catch (error) {
    console.error('Error syncing verification tier:', error);
    return { success: false, error: 'Failed to sync verification tier.' };
  }
}

