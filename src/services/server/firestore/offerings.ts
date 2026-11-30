'use server';

import { getAdminFirestore } from '@/lib/firebase-server';
import { COLLECTIONS, SUBCOLLECTIONS } from '@/lib/collections';
import type { Offering, Vote } from '@/lib/types';
import { FieldValue } from 'firebase-admin/firestore';
import { calculateGeohash, getGeohashNeighbors } from '../geohash';

/**
 * Creates a new offering with a geohash.
 */
export async function createOffering(offeringData: Omit<Offering, 'id' | 'geohash' | 'createdAt' | 'updatedAt'>): Promise<string> {
  const db = await getAdminFirestore();
  const offeringsRef = db.collection(COLLECTIONS.OFFERINGS);
  const newOfferingRef = offeringsRef.doc();

  const geohash = calculateGeohash(offeringData.location.latitude, offeringData.location.longitude);

  const offering: Offering = {
    ...offeringData,
    id: newOfferingRef.id,
    geohash,
    isActive: offeringData.isActive ?? true,
    createdAt: FieldValue.serverTimestamp(),
    updatedAt: FieldValue.serverTimestamp(),
  };

  await newOfferingRef.set(offering);
  return offering.id;
}

/**
 * Gets nearby active offerings.
 */
export async function getNearbyOfferings(lat: number, lng: number): Promise<Offering[]> {
  const db = await getAdminFirestore();
  const centerHash = calculateGeohash(lat, lng);
  const hashes = getGeohashNeighbors(centerHash);

  const offeringsRef = db.collection(COLLECTIONS.OFFERINGS);
  const snapshot = await offeringsRef
    .where('geohash', 'in', hashes)
    .where('isActive', '==', true)
    .limit(100) // Capping reads to prevent massive billing spikes in dense areas
    .get();

  return snapshot.docs.map((doc) => {
    const data = doc.data();
    return {
      ...data,
      createdAt: data.createdAt?.toDate ? data.createdAt.toDate().toISOString() : data.createdAt,
      updatedAt: data.updatedAt?.toDate ? data.updatedAt.toDate().toISOString() : data.updatedAt,
    } as Offering;
  });
}

/**
 * Gets offerings by seller ID.
 */
export async function getOfferingsBySeller(sellerId: string): Promise<Offering[]> {
  const db = await getAdminFirestore();
  const offeringsRef = db.collection(COLLECTIONS.OFFERINGS);
  const snapshot = await offeringsRef.where('sellerId', '==', sellerId).get();
  return snapshot.docs.map((doc) => {
    const data = doc.data();
    return {
      ...data,
      createdAt: data.createdAt?.toDate ? data.createdAt.toDate().toISOString() : data.createdAt,
      updatedAt: data.updatedAt?.toDate ? data.updatedAt.toDate().toISOString() : data.updatedAt,
    } as Offering;
  });
}

/**
 * Casts a vote for an offering.
 */
export async function castVote(userId: string, offeringId: string): Promise<void> {
  const db = await getAdminFirestore();
  const offeringRef = db.collection(COLLECTIONS.OFFERINGS).doc(offeringId);
  const voteRef = offeringRef.collection(SUBCOLLECTIONS.VOTES).doc(userId); // 1 vote per user

  await voteRef.set({
    id: userId,
    userId,
    offeringId,
    createdAt: FieldValue.serverTimestamp(),
  } as Vote);
}

/**
 * Gets the number of votes for an offering.
 */
export async function getVoteCount(offeringId: string): Promise<number> {
  const db = await getAdminFirestore();
  const votesRef = db.collection(COLLECTIONS.OFFERINGS).doc(offeringId).collection(SUBCOLLECTIONS.VOTES);
  const snapshot = await votesRef.count().get();
  return snapshot.data().count;
}

/**
 * Gets user's vote status for an offering
 */
export async function getUserVoteStatus(userId: string, offeringId: string): Promise<boolean> {
  const db = await getAdminFirestore();
  const voteRef = db.collection(COLLECTIONS.OFFERINGS).doc(offeringId).collection(SUBCOLLECTIONS.VOTES).doc(userId);
  const snapshot = await voteRef.get();
  return snapshot.exists;
}

/**
 * Registers an interaction with an offering (deducts credit).
 */
export async function registerOfferingInteraction(offeringId: string, userId: string): Promise<boolean> {
  const db = await getAdminFirestore();
  
  return await db.runTransaction(async (transaction) => {
    console.log(`Registering interaction for offering ${offeringId} by user ${userId}`);
    const offeringRef = db.collection(COLLECTIONS.OFFERINGS).doc(offeringId);
    const offeringDoc = await transaction.get(offeringRef);
    if (!offeringDoc.exists) return false;

    const offering = offeringDoc.data() as Offering;

    if (offering.sellerType === 'business') {
      const businessRef = db.collection(COLLECTIONS.BUSINESSES).doc(offering.sellerId);
      const businessDoc = await transaction.get(businessRef);
      if (!businessDoc.exists) return false;

      const credits = businessDoc.data()?.adCredits || 0;
      if (credits > 0) {
        transaction.update(businessRef, { adCredits: FieldValue.increment(-1) });
        return true; // Interaction registered and paid for
      }
    } else {
        // Logic for user credits could go here
    }

    return false; // Not enough credits
  });
}

