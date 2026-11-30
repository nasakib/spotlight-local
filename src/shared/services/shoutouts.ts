import { getFirestore, collection, addDoc, serverTimestamp, query, where, getDocs, limit } from 'firebase/firestore';

export async function sendShoutout(userId: string, geohash: string, message: string) {
  const db = getFirestore();
  // Set expiry for 2 hours from now
  const expiresAt = new Date();
  expiresAt.setHours(expiresAt.getHours() + 2);

  return addDoc(collection(db, 'shoutouts'), {
    userId,
    geohash,
    message,
    createdAt: serverTimestamp(),
    expiresAt, // Firestore TTL policy will target this field
  });
}

export async function getLocalShoutouts(geohash: string) {
  const db = getFirestore();
  const q = query(
    collection(db, 'shoutouts'),
    where('geohash', '==', geohash),
    limit(50)
  );
  
  const snapshot = await getDocs(q);
  return snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
}

export async function addReaction(shoutoutId: string, emojiType: '🔥' | '💯' | '👍') {
  const db = getFirestore();
  const { doc, updateDoc, increment } = await import('firebase/firestore');
  const shoutoutRef = doc(db, 'shoutouts', shoutoutId);
  
  return updateDoc(shoutoutRef, {
    [`reactions.${emojiType}`]: increment(1)
  });
}

export async function boostShoutout(shoutoutId: string, tier: 'basic' | 'extended' | 'premium') {
  const db = getFirestore();
  const { doc, updateDoc } = await import('firebase/firestore');
  
  // Calculate boost expiration based on tier
  const boostExpiresAt = new Date();
  if (tier === 'basic') boostExpiresAt.setHours(boostExpiresAt.getHours() + 12);
  else if (tier === 'extended') boostExpiresAt.setHours(boostExpiresAt.getHours() + 24);
  else if (tier === 'premium') boostExpiresAt.setHours(boostExpiresAt.getHours() + 48);

  const shoutoutRef = doc(db, 'shoutouts', shoutoutId);
  
  // Also extend the underlying document TTL (expiresAt) so it isn't deleted while boosted
  return updateDoc(shoutoutRef, {
    isBoosted: true,
    boostTier: tier,
    boostExpiresAt,
    expiresAt: boostExpiresAt 
  });
}

