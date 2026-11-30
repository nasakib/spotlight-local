import type { Metadata } from 'next';
import { Suspense } from 'react';
import dynamic from 'next/dynamic';
import { Icons } from '@/components/icons';

const LandingPageContent = dynamic(() => import('@/features/spotlight/components/landing-page'), {
  loading: () => (
    <div className="flex min-h-screen items-center justify-center">
      <Icons.spinner className="h-10 w-10 text-primary animate-spin" />
    </div>
  ),
});

export const metadata: Metadata = {
  title: 'Spotlight Local - AI-Powered Local Discovery',
  description: 'Find the best coffee shops, restaurants, and hidden gems near you with personalized AI recommendations.',
  openGraph: {
    title: 'Spotlight Local - AI-Powered Local Discovery',
    description: 'Find the best coffee shops, restaurants, and hidden gems near you with personalized AI recommendations.',
    images: ['/icons/icon-512x512.png'],
  },
};

export default function LandingPage() {
  return (
    <Suspense fallback={
      <div className="flex min-h-screen items-center justify-center">
        <Icons.spinner className="h-10 w-10 text-primary animate-spin" />
      </div>
    }>
      <LandingPageContent />
    </Suspense>
  );
}

