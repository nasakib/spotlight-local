import { NextResponse } from 'next/server';
import { stripe } from '@/lib/stripe';
import { assertActorOwnership } from '@/lib/actor-auth';
import { ApiError, apiErrorResponse, enforceRateLimit, requireUid } from '@/lib/http/api-guard';
import { createLogger } from '@/lib/logger';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const log = createLogger('checkout');

/** Credit packs sold in the wallet. Any other amount is priced at 10¢/credit within bounds. */
const PACKS: Record<number, number> = { 50: 499, 250: 1999, 800: 4999 };
const MIN_CREDITS = 5;
const MAX_CREDITS = 5000;

export function priceInCents(credits: number): number {
  return PACKS[credits] ?? credits * 10;
}

function publicOrigin(): string {
  return (process.env.NEXT_PUBLIC_URL || 'http://localhost:3000').replace(/\/$/, '');
}

export async function POST(req: Request) {
  try {
    const uid = await requireUid(req);
    enforceRateLimit(`checkout:${uid}`, 10, 10 * 60_000);

    const body = (await req.json().catch(() => null)) as
      | { amount?: unknown; actorId?: unknown; userId?: unknown; userType?: unknown }
      | null;
    const amount = Number(body?.amount);
    const actorType = body?.userType === 'BUSINESS' ? 'BUSINESS' : 'USER';
    // The purchasing actor is the signed-in user unless they explicitly buy for a business they own.
    const requestedActor = String(body?.actorId ?? body?.userId ?? uid);
    const actorId = actorType === 'BUSINESS' ? requestedActor : uid;

    if (!Number.isInteger(amount) || amount < MIN_CREDITS || amount > MAX_CREDITS) {
      throw new ApiError(400, `Credits must be a whole number between ${MIN_CREDITS} and ${MAX_CREDITS}.`);
    }
    if (actorType === 'BUSINESS') {
      try {
        await assertActorOwnership(uid, actorId, 'BUSINESS');
      } catch {
        throw new ApiError(403, 'You do not manage this business.');
      }
    }

    const origin = publicOrigin();
    const session = await stripe.checkout.sessions.create({
      payment_method_types: ['card'],
      line_items: [
        {
          price_data: {
            currency: 'usd',
            product_data: {
              name: `${amount} Spotlight Local Credits`,
              description: 'Digital credits for advertising and connections.',
            },
            unit_amount: priceInCents(amount),
          },
          quantity: 1,
        },
      ],
      mode: 'payment',
      invoice_creation: { enabled: true },
      client_reference_id: uid,
      success_url: `${origin}/wallet?success=true`,
      cancel_url: `${origin}/wallet?canceled=true`,
      metadata: {
        userId: uid,
        businessId: actorType === 'BUSINESS' ? actorId : '',
        credits: String(amount),
        userType: actorType,
        type: 'credit_purchase',
      },
    });

    return NextResponse.json({ url: session.url });
  } catch (error: unknown) {
    if (!(error instanceof ApiError)) log.error('checkout session failed', error);
    return apiErrorResponse(error, 'Checkout is unavailable right now.');
  }
}
