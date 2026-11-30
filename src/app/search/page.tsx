import type { Metadata } from 'next';
import { Suspense } from 'react';
import dynamic from 'next/dynamic';
import { Icons } from '@/components/icons';

const SearchPageContent = dynamic(() => import('@/features/search/components/search-page'), {
  loading: () => (
    <div className="flex flex-col w-full max-w-4xl mx-auto min-h-[calc(100vh-2rem)] my-2 sm:my-4 px-4 py-8 sm:px-8 border border-border/20 rounded-2xl sm:rounded-3xl bg-background/80 backdrop-blur-2xl">
      <header className="text-center mb-10 animate-pulse">
        <div className="h-10 md:h-12 w-64 bg-primary/20 rounded-lg mx-auto mb-3"></div>
        <div className="h-6 md:h-7 w-80 max-w-full bg-muted/50 rounded-lg mx-auto mb-8"></div>
      </header>
      <div className="flex justify-center mt-10">
        <Icons.spinner className="h-10 w-10 text-primary animate-spin" />
      </div>
    </div>
  ),
});

const siteUrl = (process.env.NEXT_PUBLIC_URL ?? 'https://spotlight.info').replace(/\/$/, '');
const pageTitle = 'Search Local Hidden Gems with AI | Spotlight Local';
const pageDescription = 'Use Spotlight Local\'s AI-powered search to discover coffee shops, restaurants, and experiences tailored to your vibe, budget, and location.';

export const metadata: Metadata = {
  title: pageTitle,
  description: pageDescription,
  alternates: {
    canonical: `${siteUrl}/search`,
  },
  openGraph: {
    title: pageTitle,
    description: pageDescription,
    url: `${siteUrl}/search`,
    type: 'website',
  },
  twitter: {
    card: 'summary_large_image',
    title: pageTitle,
    description: pageDescription,
  },
};

export default function SearchPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center">
          <Icons.spinner className="h-10 w-10" />
        </div>
      }
    >
      <SearchPageContent />
    </Suspense>
  );
}

