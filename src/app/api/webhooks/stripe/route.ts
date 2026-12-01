import { NextResponse } from 'next/server';
import { stripe } from '@/lib/stripe';
import { contributeToTribeSponsorshipForSession } from '@/features/tribes/server/db';
import { featureEvent } from '@/services/server/social/events';
import {
  addCreditsToActorForSession,
  getTransactionById,
  markTransactionRefundedByCharge,
  upsertCompletedCheckoutTransaction,
  upsertFailedCheckoutTransaction,
} from '@/services/server/firestore';
import { createNotification } from '@/services/server/social/notifications';

export async function POST(req: Request) {
  const body = await req.text();
  const signature = req.headers.get('stripe-signature') as string;
  const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET;

  let event;

  if (webhookSecret) {
    try {
      event = stripe.webhooks.constructEvent(body, signature, webhookSecret);
    } catch (err: unknown) {
      const errorMessage = err instanceof Error ? err.message : 'Unknown error';
      console.error(`Webhook signature verification failed.`, errorMessage);
      return NextResponse.json({ error: errorMessage }, { status: 400 });
    }
  } else if (process.env.NODE_ENV === 'production') {
    // Never accept unsigned webhooks in production: an attacker could mint credits.
    return NextResponse.json({ error: 'Webhook secret is not configured.' }, { status: 503 });
  } else {
    // For local development without webhook secret configured
    event = JSON.parse(body);
  }

  try {
    if (event.type === 'checkout.session.completed') {
      const session = event.data.object;
      const metadata = session.metadata || {};
      const existingTransaction = await getTransactionById(session.id);

      if (existingTransaction?.status === 'completed') {
        return NextResponse.json({ received: true, duplicate: true });
      }

      if (metadata && metadata.type === 'tribe_sponsorship' && metadata.tribeId && metadata.userId) {
        // Retrieve the amount actually paid in cents and convert to dollars
        const amountPaid = (session.amount_total || 0) / 100;
        
        await contributeToTribeSponsorshipForSession(metadata.tribeId, metadata.userId, amountPaid, session.id);
        console.log(`Successfully processed contribution of $${amountPaid} for tribe ${metadata.tribeId} by user ${metadata.userId}`);
      } else if (metadata && metadata.type === 'event_feature' && metadata.eventId && metadata.userId) {
        await featureEvent(metadata.eventId, metadata.userId);
        console.log(`Successfully featured event ${metadata.eventId} by user ${metadata.userId}`);
      } else if (metadata && metadata.type === 'credit_purchase' && metadata.userId && metadata.credits) {
        const actorType = metadata.userType === 'BUSINESS' ? 'BUSINESS' : 'USER';
        const actorId = actorType === 'BUSINESS' && metadata.businessId ? metadata.businessId : metadata.userId;
        
        await addCreditsToActorForSession(
          actorId,
          actorType,
          parseInt(metadata.credits, 10),
          session.id
        );
        console.log(
          `Successfully added ${metadata.credits} credits to ${actorType} ${actorId}`
        );
      }

      const transaction = await upsertCompletedCheckoutTransaction(session);
      if (metadata.userId) {
        await createNotification(
          metadata.userId,
          'purchase_receipt',
          'spotlight',
          'Spotlight Local',
          `Your receipt for ${transaction.productName} is ready.`,
          transaction.id,
          'transaction'
        );
      }
    }

    if (event.type === 'checkout.session.async_payment_failed') {
      const session = event.data.object;
      await upsertFailedCheckoutTransaction(session);
    }

    if (event.type === 'charge.refunded') {
      const charge = event.data.object;
      await markTransactionRefundedByCharge(charge);
    }

    return NextResponse.json({ received: true });
  } catch (error) {
    console.error('Error processing webhook:', error);
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
  }
}

