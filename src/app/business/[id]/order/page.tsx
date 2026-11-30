import { getAdminFirestore } from '@/lib/firebase-server';
import { COLLECTIONS, SUBCOLLECTIONS } from '@/lib/collections';
import { notFound } from 'next/navigation';
import OrderClient from './order-client';
import type { BusinessProfileData } from '@/services/server/social/users';

export default async function OrderPage({ params }: { params: Promise<{ id: string }> }) {
  const resolvedParams = await params;
  const db = await getAdminFirestore();
  
  // First attempt to find business in BUSINESS_PROFILES
  const businessRef = db.collection(COLLECTIONS.BUSINESSES).doc(resolvedParams.id);
  const businessSnap = await businessRef.get();
  
  if (!businessSnap.exists) {
    notFound();
  }

  const businessData = businessSnap.data() as BusinessProfileData;
  const acceptsInAppPayments = businessData.acceptsInAppPayments || false;
  const name = businessData.name || 'Business';

  // Find inventory items
  const inventorySnap = await db.collection(COLLECTIONS.BUSINESSES)
    .doc(resolvedParams.id)
    .collection(SUBCOLLECTIONS.INVENTORY)
    .where('status', '==', 'available')
    .get();

  const menuItems = inventorySnap.docs.map(doc => {
    const data = doc.data();
    return {
      id: doc.id,
      name: data.name || data.title || 'Item',
      price: data.price || 0,
      description: data.description || '',
    };
  });

  // If no structured inventory, provide a fallback or let client handle unstructured input
  const fallbackMenu = menuItems.length > 0 ? menuItems : [
    { id: 'custom-1', name: 'Custom Order Item 1', price: 10, description: 'Basic item' },
    { id: 'custom-2', name: 'Custom Order Item 2', price: 20, description: 'Premium item' }
  ];

  return (
    <OrderClient 
      businessId={resolvedParams.id} 
      businessName={name} 
      acceptsInAppPayments={acceptsInAppPayments} 
      menuItems={fallbackMenu}
    />
  );
}
