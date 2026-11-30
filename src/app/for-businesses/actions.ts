'use server';

import { headers } from 'next/headers';

const DEFAULT_GREEN_TAX_RATE = 0.02;

function normalizeGreenTaxRate(rate?: number): number {
  const candidate = Number(rate);
  if (!Number.isFinite(candidate)) {
    return DEFAULT_GREEN_TAX_RATE;
  }

  return Math.max(0, Math.min(candidate, 0.2));
}

export async function createCreditPurchaseCheckoutAction(
  userId: string,
  credits: number,
  amount: number,
  packageName: string,
  businessId?: string,
  options?: {
    applyGreenTax?: boolean;
    greenTaxRate?: number;
  }
): Promise<{ url?: string; error?: string }> {
  try {
    const { stripe } = await import('@/lib/stripe');
    const origin = (await headers()).get('origin') || process.env.NEXT_PUBLIC_URL || 'http://localhost:3000';
    const greenTaxRate = options?.applyGreenTax ? normalizeGreenTaxRate(options.greenTaxRate) : 0;
    const greenTaxAmount = Number((amount * greenTaxRate).toFixed(2));
    
    const session = await stripe.checkout.sessions.create({
      payment_method_types: ['card'],
      line_items: [
        {
          price_data: {
            currency: 'usd',
            product_data: {
              name: `${packageName} Ad Credits Package`,
              description: `${credits} advertising credits for Spotlight Local business promotions.`,
            },
            unit_amount: Math.round(amount * 100),
          },
          quantity: 1,
        },
        ...(greenTaxAmount > 0
          ? [
              {
                price_data: {
                  currency: 'usd',
                  product_data: {
                    name: 'Green Tax Contribution',
                    description: 'Optional sustainability contribution for tree planting, land restoration, and resilient local agriculture.',
                  },
                  unit_amount: Math.round(greenTaxAmount * 100),
                },
                quantity: 1,
              },
            ]
          : []),
      ],
      mode: 'payment',
      invoice_creation: { enabled: true },
      success_url: `${origin}/for-businesses?success=true`,
      cancel_url: `${origin}/for-businesses?canceled=true`,
      metadata: {
        userId,
        businessId: businessId || userId,
        packageName,
        credits: credits.toString(),
        greenTaxEnabled: greenTaxAmount > 0 ? 'true' : 'false',
        greenTaxRate: greenTaxRate.toString(),
        greenTaxAmount: greenTaxAmount.toFixed(2),
        type: 'credit_purchase',
      },
    });

    if (!session.url) {
      return { error: 'Stripe did not return a checkout URL.' };
    }
    return { url: session.url };
  } catch (e: unknown) {
    console.error('Stripe session creation error:', e);
    return { error: e instanceof Error ? e.message : 'Failed to create checkout session.' };
  }
}

