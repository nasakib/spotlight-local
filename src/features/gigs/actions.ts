'use server';

import { getAdminFirestore } from '@/lib/firebase-server';
import { authedAction } from '@/lib/authed-action';
import { FieldValue } from 'firebase-admin/firestore';
import { relayToConnectome } from '@/app/actions/connectome';

// Post a new gig
export const createGigAction = authedAction(
  async (
    uid: string,
    title: string,
    description: string,
    payoutUsd: number,
    lat: number,
    lng: number,
    geohash: string
  ) => {
    const db = await getAdminFirestore();

    const gigRef = await db.collection('gigs').add({
      creatorId: uid,
      title,
      description,
      payoutUsd,
      lat,
      lng,
      geohash,
      status: 'open',
      createdAt: FieldValue.serverTimestamp(),
    });

    return { success: true, gigId: gigRef.id };
  }
);

// Freelancer claims gig (simulated escrow logic where funds are "locked")
export const claimGigAction = authedAction(async (uid: string, gigId: string) => {
  const db = await getAdminFirestore();

  const gigRef = db.collection('gigs').doc(gigId);
  const gigDoc = await gigRef.get();
  if (!gigDoc.exists) throw new Error('Gig not found');

  const gig = gigDoc.data();
  if (gig?.status !== 'open') throw new Error('Gig is not open for claiming');
  if (gig?.creatorId === uid) throw new Error('Cannot claim your own gig');

  await gigRef.update({
    status: 'in-progress',
    claimedById: uid,
    claimedAt: FieldValue.serverTimestamp(),
  });

  return { success: true };
});

// Complete the gig, release funds, and emit the connectome event
export const completeGigAction = authedAction(async (uid: string, gigId: string) => {
  const db = await getAdminFirestore();

  const gigRef = db.collection('gigs').doc(gigId);
  const gigDoc = await gigRef.get();

  if (!gigDoc.exists) throw new Error('Gig not found');

  const gig = gigDoc.data();
  if (gig?.status !== 'in-progress') throw new Error('Gig is not in progress');
  if (gig?.creatorId !== uid && gig?.claimedById !== uid) {
    throw new Error('Only the creator or the assigned worker can complete this gig.');
  }

  await gigRef.update({
    status: 'completed',
    completedAt: FieldValue.serverTimestamp(),
  });

  if (gig?.geohash && gig?.payoutUsd) {
    await relayToConnectome('gig_completed', gig.geohash, gig.payoutUsd);
  }

  return { success: true };
});
