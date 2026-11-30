import { getAdminFirestore } from '@/lib/firebase-server';
import { COLLECTIONS } from '@/lib/collections';
import PulseDealsClient from './pulse-deals-client';
import { getAuth } from 'firebase-admin/auth';
import { cookies } from 'next/headers';
import type { PulseDeal } from '@/services/server/commerce/pulse-deals';

export default async function PulseDealsPage() {
  const db = await getAdminFirestore();
  const auth = getAuth();
  const cookiesList = await cookies();
  const sessionCookie = cookiesList.get('session')?.value;

  if (!sessionCookie) {
    return <div>Unauthorized</div>;
  }

  let decodedClaims;
  try {
    decodedClaims = await auth.verifySessionCookie(sessionCookie, true);
  } catch {
    return <div>Unauthorized</div>;
  }

  const userId = decodedClaims.uid;
  
  // Find business owned by this user
  const businessSnap = await db.collection(COLLECTIONS.BUSINESSES)
    .where('ownerId', '==', userId)
    .limit(1)
    .get();

  if (businessSnap.empty) {
    return <div>No business profile found.</div>;
  }

  const businessDoc = businessSnap.docs[0];
  const businessId = businessDoc.id;
  const data = businessDoc.data();
  const businessLocation = {
    lat: data.latitude || 37.7749,
    lng: data.longitude || -122.4194
  };

  const dealsSnap = await db.collection('pulse_deals')
    .where('businessId', '==', businessId)
    .orderBy('createdAt', 'desc')
    .limit(20)
    .get();

  const deals = dealsSnap.docs.map(doc => ({
    id: doc.id,
    ...doc.data()
  })) as PulseDeal[];

  return <PulseDealsClient businessId={businessId} initialDeals={deals} businessLocation={businessLocation} />;
}
