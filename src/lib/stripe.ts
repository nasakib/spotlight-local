import Stripe from 'stripe';

const isDuringNextBuildPhase = process.env.NEXT_PHASE === 'phase-production-build';

if (!process.env.STRIPE_SECRET_KEY && process.env.NODE_ENV !== 'test' && !isDuringNextBuildPhase) {
  console.warn('STRIPE_SECRET_KEY is missing. Stripe integrations will fail in production.');
}

export const stripe = new Stripe(process.env.STRIPE_SECRET_KEY || 'sk_test_mock', {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  apiVersion: '2023-10-16' as any, // Using stable api version available in standard stripe packages
  appInfo: {
    name: 'Spotlight Local',
    version: '1.0.0',
  },
});

