'use server';

import { headers } from 'next/headers';

import { authedAction } from '@/lib/authed-action';
import { friendlyError } from '@/shared/utils/friendly-error';

function assertActorMatch(authUserId: string, expectedUserId: string) {
  if (!expectedUserId || authUserId !== expectedUserId) {
    throw new Error('Unauthorized access attempt.');
  }
}

export async function getPublicEventsAction(lat?: number, lng?: number) {
  try {
    const { getPublicEvents } = await import('@/services/server/social/events');
    const events = await getPublicEvents(lat, lng);
    return JSON.parse(JSON.stringify({ events }));
  } catch (e: unknown) {
    return { error: friendlyError(e, 'Failed to fetch public events.') };
  }
}

export async function getFeaturedEventsAction() {
  try {
    const { getFeaturedEvents } = await import('@/services/server/social/events');
    const events = await getFeaturedEvents();
    return JSON.parse(JSON.stringify({ events }));
  } catch (e: unknown) {
    return { error: friendlyError(e, 'Failed to fetch featured events.') };
  }
}

export async function seedMockEventsAction() {
  try {
    const { seedMockPublicEvents } = await import('@/services/server/social/events');
    await seedMockPublicEvents();
    return { success: true };
  } catch (e: unknown) {
    return { error: friendlyError(e, 'Failed to seed mock events.') };
  }
}

export const createEventFeatureCheckoutAction = authedAction(
  async (
    authUserId: string,
    eventId: string,
    userId: string,
    amount: number = 15
  ): Promise<{ url?: string; error?: string }> => {
    try {
      assertActorMatch(authUserId, userId);
      const { stripe } = await import('@/lib/stripe');
      const origin = (await headers()).get('origin') || process.env.NEXT_PUBLIC_URL || 'http://localhost:3000';

      const session = await stripe.checkout.sessions.create({
        payment_method_types: ['card'],
        line_items: [
          {
            price_data: {
              currency: 'usd',
              product_data: {
                name: 'Feature Event',
                description: 'Boost your event visibility on the Public Events board.',
              },
              unit_amount: Math.round(amount * 100),
            },
            quantity: 1,
          },
        ],
        mode: 'payment',
        invoice_creation: { enabled: true },
        success_url: `${origin}/events?success=true`,
        cancel_url: `${origin}/events?canceled=true`,
        metadata: {
          eventId,
          userId,
          type: 'event_feature',
        },
      });

      if (!session.url) {
        return { error: 'Stripe did not return a checkout URL.' };
      }

      return { url: session.url };
    } catch (e: unknown) {
      console.error('Stripe session creation error:', e);
      return { error: friendlyError(e, 'Failed to create checkout session.') };
    }
  }
);
