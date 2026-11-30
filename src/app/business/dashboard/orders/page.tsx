import { getAdminFirestore } from '@/lib/firebase-server';
import { COLLECTIONS } from '@/lib/collections';
import BusinessOrdersClient from './order-dashboard-client';
import { getAuth } from 'firebase-admin/auth';
import { cookies } from 'next/headers';
import type { Order } from '@/services/server/commerce/orders';

export default async function BusinessOrdersPage() {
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

  const ordersSnap = await db.collection(COLLECTIONS.ORDERS)
    .where('businessId', '==', businessId)
    .orderBy('createdAt', 'desc')
    .limit(50)
    .get();

  const orders = ordersSnap.docs.map(doc => ({
    id: doc.id,
    ...doc.data()
  })) as Order[];

  return <BusinessOrdersClient businessId={businessId} initialOrders={orders} />;
}

