'use server';

import { getAdminFirestore } from '@/lib/firebase-server';
import { requireUser } from '@/lib/server-auth';
import ngeohash from 'ngeohash';
import { FieldValue } from 'firebase-admin/firestore';

export async function sendShoutOutAction(content: string, lat: number, lng: number, lifespanHours: number = 24) {
  const user = await requireUser();
  const db = await getAdminFirestore();
  
  const geohash = ngeohash.encode(lat, lng);
  const expiresAt = new Date();
  expiresAt.setHours(expiresAt.getHours() + lifespanHours);

  // Update user's current geohash for security rules and presence
  await db.collection('users').doc(user.uid).update({
    currentGeohash: geohash,
    lastActive: FieldValue.serverTimestamp(),
  });

  const messageRef = await db.collection('ephemeral_messages').add({
    userId: user.uid,
    geohash,
    content,
    createdAt: FieldValue.serverTimestamp(),
    expiresAt: expiresAt,
  });

  return { success: true, messageId: messageRef.id };
}

