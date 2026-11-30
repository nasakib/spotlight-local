'use server';

import { getAdminFirestore } from '@/lib/firebase-server';
import { sanitizeForFirestore } from '@/shared/utils/firestore';
import { COLLECTIONS, SUBCOLLECTIONS } from '@/lib/collections';
import { FieldValue } from 'firebase-admin/firestore';
import type { PublicPlan, PublicPlanParticipant, ChatMessage, PlanView } from '@/lib/types';
import { encryptMessageContent, decryptMessageContent } from '@/shared/utils/message-crypto';

// =================================================================
// PUBLIC PLANS
// =================================================================

/**
 * Adds a public plan.
 */
export async function addPublicPlan(planData: Omit<PublicPlan, 'id' | 'createdAt' | 'participants'>): Promise<string> {
  const db = await getAdminFirestore();
  if (!planData.proposer?.userId) {
    throw new Error('User must be authenticated.');
  }

  const encryptedActivities = await Promise.all(
    (planData.activities || []).map(async (act) => ({
      ...act,
      description: await encryptMessageContent(act.description),
      establishment: act.establishment ? await encryptMessageContent(act.establishment) : undefined,
    }))
  );

  const finalPlanData = {
    ...planData,
    publicTitle: await encryptMessageContent(planData.publicTitle),
    summary: await encryptMessageContent(planData.summary),
    activities: encryptedActivities,
    participants: [planData.proposer],
    createdAt: FieldValue.serverTimestamp(),
  };
  const sanitizedData = sanitizeForFirestore(finalPlanData);
  const docRef = await db.collection(COLLECTIONS.PUBLIC_PLANS).add(sanitizedData);

  await addChatMessageToPlan(docRef.id, {
    userId: 'system',
    userName: 'System',
    userPhotoURL: null,
    text: `${planData.proposer.userName} created the plan.`,
  });

  return docRef.id;
}

async function decryptPublicPlanData(data: Record<string, unknown>): Promise<Record<string, unknown>> {
  const publicTitle = typeof data.publicTitle === 'string' ? await decryptMessageContent(data.publicTitle) : data.publicTitle;
  const summary = typeof data.summary === 'string' ? await decryptMessageContent(data.summary) : data.summary;
  
  const activities = Array.isArray(data.activities)
    ? await Promise.all(
        data.activities.map(async (act: Record<string, unknown>) => ({
          ...act,
          description: typeof act.description === 'string' ? await decryptMessageContent(act.description) : act.description,
          establishment: typeof act.establishment === 'string' ? await decryptMessageContent(act.establishment) : act.establishment,
        }))
      )
    : data.activities;

  return { ...data, publicTitle, summary, activities };
}

/**
 * Gets all public plans.
 */
export async function getAllPublicPlans(): Promise<PublicPlan[]> {
  const db = await getAdminFirestore();
  const q = db.collection(COLLECTIONS.PUBLIC_PLANS).orderBy('createdAt', 'desc');
  const querySnapshot = await q.get();
  
  const plans = await Promise.all(
    querySnapshot.docs.map(async (doc) => {
      const data = await decryptPublicPlanData(doc.data());
      const createdAt = data.createdAt as { toDate?: () => Date };
      if (createdAt?.toDate) {
        return {
          id: doc.id,
          ...data,
          createdAt: createdAt.toDate().toISOString(),
        } as PublicPlan;
      }
      return { id: doc.id, ...data } as PublicPlan;
    })
  );
  
  return plans.filter(Boolean);
}

/**
 * Gets plans for a specific user.
 */
export async function getPlansByActorId(userId: string): Promise<PublicPlan[]> {
  const db = await getAdminFirestore();
  const q = db.collection(COLLECTIONS.PUBLIC_PLANS).where('proposer.userId', '==', userId).orderBy('createdAt', 'desc');
  const querySnapshot = await q.get();
  
  const plans = await Promise.all(
    querySnapshot.docs.map(async (doc) => {
      const data = await decryptPublicPlanData(doc.data());
      const createdAt = data.createdAt as { toDate?: () => Date };
      if (createdAt?.toDate) {
        return {
          id: doc.id,
          ...data,
          createdAt: createdAt.toDate().toISOString(),
        } as PublicPlan;
      }
      return { id: doc.id, ...data } as PublicPlan;
    })
  );
  
  return plans.filter(Boolean);
}

/**
 * Gets a public plan by ID.
 */
export async function getPublicPlanById(planId: string): Promise<PublicPlan | null> {
  const db = await getAdminFirestore();
  if (!planId) return null;

  const planRef = db.collection(COLLECTIONS.PUBLIC_PLANS).doc(planId);
  const docSnap = await planRef.get();

  if (docSnap.exists) {
    const rawData = docSnap.data();
    if (rawData) {
      const data = await decryptPublicPlanData(rawData);
      const createdAt = data.createdAt as { toDate?: () => Date };
      if (createdAt?.toDate) {
        return {
          id: docSnap.id,
          ...data,
          createdAt: createdAt.toDate().toISOString(),
        } as PublicPlan;
      }
      return { id: docSnap.id, ...data } as PublicPlan;
    }
  }
  return null;
}

/**
 * Joins a public plan.
 */
export async function joinPublicPlan(planId: string, participant: PublicPlanParticipant): Promise<void> {
  const db = await getAdminFirestore();
  if (!planId) throw new Error('A valid Plan ID is required.');
  if (!participant?.userId) throw new Error('A valid participant is required.');

  const planRef = db.collection(COLLECTIONS.PUBLIC_PLANS).doc(planId);

  await db.runTransaction(async (transaction) => {
    const planSnap = await transaction.get(planRef);
    if (!planSnap.exists) throw new Error('Plan not found.');
    const planData = planSnap.data() as PublicPlan;
    if (planData.participants.length >= planData.maxAttendees)
        throw new Error('This plan is full.');
    if (planData.participants.some((p) => p.userId === participant.userId))
        throw new Error('You have already joined.');

    const sanitizedParticipant = sanitizeForFirestore(participant);
    transaction.update(planRef, { participants: FieldValue.arrayUnion(sanitizedParticipant) });
  });

  await addChatMessageToPlan(planId, {
    userId: 'system',
    userName: 'System',
    userPhotoURL: null,
    text: `${participant.userName} has joined the plan!`,
  });
}

// =================================================================
// PLAN VIEWS
// =================================================================

/**
 * Adds a plan view. Uses set with merge to avoid duplicate records for the same viewer.
 */
export async function addPlanView(viewData: Omit<PlanView, 'id' | 'viewedAt'>): Promise<void> {
  const db = await getAdminFirestore();
  if (!viewData.planId || !viewData.viewerId) return;

  const viewsRef = db
    .collection(COLLECTIONS.PUBLIC_PLANS)
    .doc(viewData.planId)
    .collection('views')
    .doc(viewData.viewerId);

  const sanitizedData = sanitizeForFirestore(viewData);
  await viewsRef.set({
    ...sanitizedData,
    viewedAt: FieldValue.serverTimestamp(),
  }, { merge: true });
}

/**
 * Gets views for a public plan.
 */
export async function getPlanViews(planId: string): Promise<PlanView[]> {
  const db = await getAdminFirestore();
  if (!planId) return [];

  const viewsRef = db
    .collection(COLLECTIONS.PUBLIC_PLANS)
    .doc(planId)
    .collection('views')
    .orderBy('viewedAt', 'desc');

  const querySnapshot = await viewsRef.get();
  
  return querySnapshot.docs.map(doc => {
    const data = doc.data();
    const viewedAt = data.viewedAt as { toDate?: () => Date };
    return {
      id: doc.id,
      ...data,
      viewedAt: viewedAt?.toDate ? viewedAt.toDate().toISOString() : undefined,
    } as PlanView;
  });
}

// =================================================================
// PLAN CHAT
// =================================================================

export async function addChatMessageToPlan(planId: string, messageData: Omit<ChatMessage, 'id' | 'createdAt'>): Promise<void> {
  const db = await getAdminFirestore();
  if (!planId || !messageData.userId) return;

  const messagesRef = db
    .collection(COLLECTIONS.PUBLIC_PLANS)
    .doc(planId)
    .collection(SUBCOLLECTIONS.CHAT);

  const encryptedText = await encryptMessageContent(messageData.text);
  const sanitizedMessage = sanitizeForFirestore({
    ...messageData,
    text: encryptedText,
  });
  await messagesRef.add({
    ...sanitizedMessage,
    createdAt: FieldValue.serverTimestamp(),
  });
}

/**
 * Deletes a public plan.
 */
export async function deletePublicPlan(planId: string, userId: string): Promise<void> {
  const db = await getAdminFirestore();
  if (!planId) throw new Error('A valid Plan ID is required.');
  if (!userId) throw new Error('A valid user ID is required.');

  const planRef = db.collection(COLLECTIONS.PUBLIC_PLANS).doc(planId);
  const docSnap = await planRef.get();

  if (!docSnap.exists) {
    throw new Error('Plan not found.');
  }

  const data = docSnap.data();
  if (data?.proposer?.userId !== userId) {
    throw new Error('You do not have permission to delete this plan.');
  }

  await planRef.delete();
}

