import { Suspense } from 'react';
import dynamic from 'next/dynamic';
import { Icons } from '@/components/icons';

const SavedSpotsPageContent = dynamic(() => import('@/features/saved-spots').then(mod => mod.SavedSpotsPageContent), {
  loading: () => (
    <div className="flex flex-col w-full max-w-5xl mx-auto min-h-[calc(100vh-2rem)] my-2 sm:my-4 px-4 py-8 items-center justify-center">
      <Icons.spinner className="h-10 w-10 text-primary animate-spin" />
    </div>
  ),
});

export default function SavedSpotsPage() {
  return (
    <Suspense fallback={
      <div className="flex flex-col w-full min-h-[calc(100vh-2rem)] items-center justify-center">
        <Icons.spinner className="h-10 w-10 text-primary animate-spin" />
      </div>
    }>
      <SavedSpotsPageContent />
    </Suspense>
  );
}

