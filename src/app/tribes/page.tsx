'use client';

import { Suspense } from 'react';
import dynamic from 'next/dynamic';
import { Icons } from '@/components/icons';

const TribesPageClient = dynamic(() => import('@/features/tribes/components/tribes-page-client').then(mod => mod.TribesPageClient), {
  loading: () => (
    <div className="flex justify-center py-20">
      <Icons.spinner className="h-10 w-10 text-primary animate-spin" />
    </div>
  ),
});

export default function TribesPage() {
  return (
    <div className="flex flex-col w-full max-w-5xl mx-auto min-h-[calc(100vh-2rem)] my-2 sm:my-4 px-4 py-8 sm:px-8 border border-border/20 rounded-2xl sm:rounded-3xl bg-background/80 backdrop-blur-2xl overflow-hidden shadow-sm">
      <Suspense fallback={
        <div className="flex justify-center py-20">
          <Icons.spinner className="h-10 w-10 text-primary animate-spin" />
        </div>
      }>
        <TribesPageClient />
      </Suspense>
    </div>
  );
}

