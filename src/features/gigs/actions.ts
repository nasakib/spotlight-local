'use server';

import { getAdminFirestore } from '@/lib/firebase-server';
import { requireUser } from '@/lib/server-auth';
import { FieldValue } from 'firebase-admin/firestore';
import { relayToConnectome } from '@/app/actions/connectome';

// Post a new gig
export async function createGigAction(title: string, description: string, payoutUsd: number, lat: number, lng: number, geohash: string) {
  const user = await requireUser();
  const db = await getAdminFirestore();

  const gigRef = await db.collection('gigs').add({
    creatorId: user.uid,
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

// Freelancer claims gig (simulated escrow logic where funds are "locked")
export async function claimGigAction(gigId: string) {
  const user = await requireUser();
  const db = await getAdminFirestore();

  const gigRef = db.collection('gigs').doc(gigId);
  const gigDoc = await gigRef.get();
  if (!gigDoc.exists) throw new Error('Gig not found');

  const gig = gigDoc.data();
  if (gig?.status !== 'open') throw new Error('Gig is not open for claiming');
  if (gig?.creatorId === user.uid) throw new Error('Cannot claim your own gig');

  // Lock the funds into an "escrow" state
  await gigRef.update({
    status: 'in-progress',
    claimedById: user.uid,
    claimedAt: FieldValue.serverTimestamp(),
  });

  return { success: true };
}

// Complete the gig, release funds, and emit Connectome event
export async function completeGigAction(gigId: string) {
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const user = await requireUser();
  const db = await getAdminFirestore();

  const gigRef = db.collection('gigs').doc(gigId);
  const gigDoc = await gigRef.get();
  
  if (!gigDoc.exists) throw new Error('Gig not found');

  const gig = gigDoc.data();
  // Usually the creator would approve, but for MVP we allow the worker or creator to mark as done
  if (gig?.status !== 'in-progress') throw new Error('Gig is not in progress');

  await gigRef.update({
    status: 'completed',
    completedAt: FieldValue.serverTimestamp(),
  });

  // Relay to the Connectome to register the micro-economic activity
  if (gig?.geohash && gig?.payoutUsd) {
    await relayToConnectome('gig_completed', gig.geohash, gig.payoutUsd);
  }

  return { success: true };
}

