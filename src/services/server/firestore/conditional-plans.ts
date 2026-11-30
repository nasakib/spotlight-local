'use server';

import { getAdminFirestore } from '@/lib/firebase-server';
import { sanitizeForFirestore } from '@/shared/utils/firestore';
import { COLLECTIONS, SUBCOLLECTIONS } from '@/lib/collections';
import { FieldValue } from 'firebase-admin/firestore';
import type { PlanIdea, SavedPlan, SavedPlanConditions } from '@/lib/types';

import { encryptMessageContent, decryptMessageContent } from '@/shared/utils/message-crypto';

// =================================================================
// CONDITIONAL / SAVED PLANS
// =================================================================

/**
 * Adds a saved plan for a user.
 */
export async function addSavedPlan(userId: string, plan: PlanIdea, conditions: SavedPlanConditions): Promise<string> {
  const db = await getAdminFirestore();
  if (!userId) {
    throw new Error('User must be authenticated.');
  }

  const savedPlansRef = db
    .collection(COLLECTIONS.USERS)
    .doc(userId)
    .collection(SUBCOLLECTIONS.SAVED_PLANS);

  const encryptedPlan = {
    ...plan,
    title: await encryptMessageContent(plan.title),
    description: await encryptMessageContent(plan.description),
    activities: await Promise.all(plan.activities.map(a => encryptMessageContent(a))),
    suggestedDate: plan.suggestedDate ? await encryptMessageContent(plan.suggestedDate) : undefined,
  };

  const dataToSave = {
    ...encryptedPlan,
    userId,
    conditions,
    createdAt: FieldValue.serverTimestamp(),
  };
  const sanitizedData = sanitizeForFirestore(dataToSave);
  const docRef = await savedPlansRef.add(sanitizedData);
  return docRef.id;
}

/**
 * Deletes a saved plan for a user.
 */
export async function deleteSavedPlan(userId: string, planId: string): Promise<void> {
  const db = await getAdminFirestore();
  if (!userId || !planId) {
    throw new Error('User and plan ID are required.');
  }
  await db
    .collection(COLLECTIONS.USERS)
    .doc(userId)
    .collection(SUBCOLLECTIONS.SAVED_PLANS)
    .doc(planId)
    .delete();
}

/**
 * Gets the saved plans for a user.
 */
export async function getSavedPlans(userId: string): Promise<SavedPlan[]> {
  const db = await getAdminFirestore();
  if (!userId) {
    return [];
  }
  const q = db
    .collection(COLLECTIONS.USERS)
    .doc(userId)
    .collection(SUBCOLLECTIONS.SAVED_PLANS)
    .orderBy('createdAt', 'desc');
  const querySnapshot = await q.get();
  
  const plans = await Promise.all(
    querySnapshot.docs.map(async (doc) => {
      const data = doc.data();
      const createdAt = data.createdAt;
      
      const title = typeof data.title === 'string' ? await decryptMessageContent(data.title) : data.title;
      const description = typeof data.description === 'string' ? await decryptMessageContent(data.description) : data.description;
      const activities = Array.isArray(data.activities) 
        ? await Promise.all(data.activities.map(async (a: string) => typeof a === 'string' ? await decryptMessageContent(a) : a))
        : data.activities;
      const suggestedDate = typeof data.suggestedDate === 'string' ? await decryptMessageContent(data.suggestedDate) : data.suggestedDate;

      const basePlan = {
        id: doc.id,
        ...data,
        title,
        description,
        activities,
        suggestedDate,
      };

      if (createdAt?.toDate) {
        return {
          ...basePlan,
          createdAt: createdAt.toDate().toISOString(),
        } as SavedPlan;
      }
      return basePlan as SavedPlan;
    })
  );
  
  return plans.filter(Boolean);
}

