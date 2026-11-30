import { getAdminFirestore } from '@/lib/firebase-server';
import { COLLECTIONS } from '@/lib/collections';
import BusinessAdsClient from './ads-dashboard-client';
import { getAuth } from 'firebase-admin/auth';
import { cookies } from 'next/headers';
import type { AdCampaign } from '@/services/server/commerce/ads';

export default async function BusinessAdsPage() {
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

  const businessId = businessSnap.docs[0].id;
  const businessData = businessSnap.docs[0].data();
  const balance = businessData?.adCredits || 0;

  // Extract business location for ad targeting pre-fill
  const businessLocation = businessData?.latitude && businessData?.longitude
    ? {
        lat: businessData.latitude as number,
        lng: businessData.longitude as number,
        city: businessData.city as string | undefined,
        state: businessData.state as string | undefined,
      }
    : undefined;

  const adsSnap = await db.collection(COLLECTIONS.AD_CAMPAIGNS)
    .where('businessId', '==', businessId)
    .orderBy('createdAt', 'desc')
    .limit(20)
    .get();

  const campaigns = adsSnap.docs.map(doc => ({
    id: doc.id,
    ...doc.data()
  })) as AdCampaign[];

  return <BusinessAdsClient businessId={businessId} initialBalance={balance} campaigns={campaigns} businessLocation={businessLocation} />;
}

