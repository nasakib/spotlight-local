import { NextResponse } from 'next/server';
import { stripe } from '@/lib/stripe';
import { headers } from 'next/headers';

export async function POST(req: Request) {
  try {
    const { amount, userId, userType } = await req.json();

    if (!amount || !userId || !userType) {
      return NextResponse.json({ error: 'Missing required parameters.' }, { status: 400 });
    }

    if (amount < 5) {
      return NextResponse.json({ error: 'Minimum purchase is 5 credits.' }, { status: 400 });
    }

    const headersList = await headers();
    const origin = headersList.get('origin') || 'https://spotlightlocal.com';

    const getPriceInCents = (credits: number) => {
      switch (credits) {
        case 50: return 499; // $4.99
        case 250: return 1999; // $19.99
        case 800: return 4999; // $49.99
        default: return credits * 10; // Fallback: ~10 cents per credit
      }
    };

    const unitAmountCents = getPriceInCents(amount);

    // Create a Checkout Session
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
            unit_amount: unitAmountCents,
          },
          quantity: 1,
        },
      ],
      mode: 'payment',
      invoice_creation: { enabled: true },
      success_url: `${origin}/wallet?success=true`,
      cancel_url: `${origin}/wallet?canceled=true`,
      metadata: {
        userId, // The actor ID initiating the purchase
        businessId: userType === 'BUSINESS' ? userId : '', // Pass businessId for the webhook
        credits: amount.toString(), // Webhook expects 'credits' not 'creditAmount'
        userType, // 'USER' or 'BUSINESS'
        type: 'credit_purchase',
      },
    });

    return NextResponse.json({ url: session.url });
  } catch (error: unknown) {
    console.error('Stripe Checkout Error:', error);
    return NextResponse.json({ error: error instanceof Error ? error.message : 'Unknown' }, { status: 500 });
  }
}

