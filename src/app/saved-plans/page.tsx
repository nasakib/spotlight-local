import { Suspense } from 'react';
import dynamic from 'next/dynamic';
import { Icons } from '@/components/icons';

const SavedPlansClient = dynamic(() => import('./saved-plans-client'), {
  loading: () => (
    <div className="flex justify-center py-20">
      <Icons.spinner className="h-10 w-10 text-primary animate-spin" />
    </div>
  ),
});

export const metadata = {
  title: 'Saved Plans',
  description: 'Your saved AI-generated plans. They automatically appear in your calendar.',
};

export default function SavedPlansPage() {
  return (
    <div className="w-full max-w-3xl mx-auto px-4 py-8">
      <header className="mb-8">
        <h1 className="text-3xl font-bold tracking-tight text-primary">Saved Plans</h1>
        <p className="mt-2 text-muted-foreground">
          Your AI-generated plans saved here automatically appear in your Calendar.
        </p>
      </header>
      <Suspense fallback={
        <div className="flex justify-center py-20">
          <Icons.spinner className="h-10 w-10 text-primary animate-spin" />
        </div>
      }>
        <SavedPlansClient />
      </Suspense>
    </div>
  );
}

