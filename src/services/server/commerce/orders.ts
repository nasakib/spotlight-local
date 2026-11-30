import { getAdminFirestore } from '@/lib/firebase-server';
import { COLLECTIONS } from '@/lib/collections';
import { FieldValue } from 'firebase-admin/firestore';
import { stripe } from '@/lib/stripe';

/** Valid order status transitions. */
const VALID_TRANSITIONS: Record<string, string[]> = {
  'pending': ['confirmed', 'canceled', 'no-show'],
  'confirmed': ['completed', 'no-show', 'canceled'],
  'completed': [],
  'no-show': [],
  'canceled': [],
};

function assertValidTransition(current: string, next: string): void {
  const allowed = VALID_TRANSITIONS[current];
  if (!allowed || !allowed.includes(next)) {
    throw new Error(`Invalid order transition: ${current} → ${next}`);
  }
}

export interface OrderItem {
  id: string;
  name: string;
  price: number;
  quantity: number;
}

export interface Order {
  id: string;
  userId: string;
  businessId: string;
  items: OrderItem[];
  totalAmount: number;
  status: 'pending' | 'confirmed' | 'completed' | 'no-show' | 'canceled';
  paymentMethod: 'in-person' | 'in-app';
  paymentStatus: 'pending' | 'paid' | 'unpaid';
  stripeSessionId?: string;
  createdAt: string;
  updatedAt: string;
}

export async function placeOrder(
  userId: string,
  businessId: string,
  items: OrderItem[],
  paymentMethod: 'in-person' | 'in-app',
  originUrl?: string
): Promise<{ orderId: string; stripeUrl?: string }> {
  const db = await getAdminFirestore();
  const ordersRef = db.collection(COLLECTIONS.ORDERS);
  const businessRef = db.collection(COLLECTIONS.BUSINESSES).doc(businessId);
  const newOrderRef = ordersRef.doc();
  const orderId = newOrderRef.id;

  const totalAmount = items.reduce((sum, item) => sum + item.price * item.quantity, 0);

  const businessSnap = await businessRef.get();
  if (!businessSnap.exists) {
    throw new Error('Business not found');
  }

  const businessData = businessSnap.data() || {};
  if (paymentMethod === 'in-app' && !businessData.acceptsInAppPayments) {
    throw new Error('This business does not accept in-app payments.');
  }

  let stripeUrl: string | undefined;
  let stripeSessionId: string | undefined;

  if (paymentMethod === 'in-app') {
    if (!originUrl) throw new Error('originUrl required for in-app payment');

    const session = await stripe.checkout.sessions.create({
      payment_method_types: ['card'],
      line_items: items.map((item) => ({
        price_data: {
          currency: 'usd',
          product_data: {
            name: item.name,
          },
          unit_amount: Math.round(item.price * 100),
        },
        quantity: item.quantity,
      })),
      mode: 'payment',
      invoice_creation: { enabled: true },
      success_url: `${originUrl}/orders/${orderId}?success=true`,
      cancel_url: `${originUrl}/orders/${orderId}?canceled=true`,
      metadata: {
        type: 'in_app_order',
        orderId,
        userId,
        businessId,
      },
    });

    stripeUrl = session.url!;
    stripeSessionId = session.id;
  }

  const now = new Date().toISOString();
  const order: Order = {
    id: orderId,
    userId,
    businessId,
    items,
    totalAmount,
    status: 'pending',
    paymentMethod,
    paymentStatus: paymentMethod === 'in-app' ? 'pending' : 'unpaid',
    stripeSessionId,
    createdAt: now,
    updatedAt: now,
  };

  await newOrderRef.set({
    ...order,
    createdAt: FieldValue.serverTimestamp(),
    updatedAt: FieldValue.serverTimestamp(),
  });

  return { orderId, stripeUrl };
}

export async function markOrderConfirmed(orderId: string, businessId: string): Promise<void> {
  const db = await getAdminFirestore();
  const orderRef = db.collection(COLLECTIONS.ORDERS).doc(orderId);

  await db.runTransaction(async (transaction) => {
    const doc = await transaction.get(orderRef);
    if (!doc.exists) throw new Error('Order not found');
    if (doc.data()?.businessId !== businessId) throw new Error('Unauthorized');

    const currentStatus = doc.data()?.status as string;
    assertValidTransition(currentStatus, 'confirmed');

    transaction.update(orderRef, {
      status: 'confirmed',
      updatedAt: FieldValue.serverTimestamp(),
    });
  });
}

export async function markOrderComplete(orderId: string, businessId: string): Promise<void> {
  const db = await getAdminFirestore();
  const orderRef = db.collection(COLLECTIONS.ORDERS).doc(orderId);

  await db.runTransaction(async (transaction) => {
    const doc = await transaction.get(orderRef);
    if (!doc.exists) throw new Error('Order not found');
    if (doc.data()?.businessId !== businessId) throw new Error('Unauthorized');

    const currentStatus = doc.data()?.status as string;
    assertValidTransition(currentStatus, 'completed');

    transaction.update(orderRef, {
      status: 'completed',
      updatedAt: FieldValue.serverTimestamp(),
    });
  });
}

export async function markOrderNoShow(orderId: string, businessId: string): Promise<void> {
  const db = await getAdminFirestore();
  const orderRef = db.collection(COLLECTIONS.ORDERS).doc(orderId);

  await db.runTransaction(async (transaction) => {
    const doc = await transaction.get(orderRef);
    if (!doc.exists) throw new Error('Order not found');
    if (doc.data()?.businessId !== businessId) throw new Error('Unauthorized');
    const currentStatus = doc.data()?.status as string;
    assertValidTransition(currentStatus, 'no-show');

    const userId = doc.data()?.userId;

    transaction.update(orderRef, {
      status: 'no-show',
      updatedAt: FieldValue.serverTimestamp(),
    });

    if (userId) {
      // Decrease reputation
      const repRef = db.collection(COLLECTIONS.USERS).doc(userId).collection('reputation').doc(businessId);
      const repDoc = await transaction.get(repRef);
      
      let newScore = 100;
      if (repDoc.exists) {
        newScore = repDoc.data()?.score ?? 100;
      }
      
      newScore = Math.max(0, newScore - 10);
      
      transaction.set(repRef, {
        score: newScore,
        lastNoShow: FieldValue.serverTimestamp(),
        updatedAt: FieldValue.serverTimestamp(),
      }, { merge: true });
    }
  });
}

