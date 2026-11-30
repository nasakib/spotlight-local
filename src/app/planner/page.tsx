import { Suspense } from 'react';
import dynamic from 'next/dynamic';
import { Icons } from '@/components/icons';

const PlannerPageContent = dynamic(
  () => import('@/features/planner').then((mod) => mod.PlannerPageContent),
  {
    loading: () => (
      <div className="flex flex-col w-full max-w-5xl mx-auto min-h-[calc(100vh-2rem)] my-2 sm:my-4 px-4 py-8 sm:px-8 border border-border/20 rounded-2xl sm:rounded-3xl bg-background/80 backdrop-blur-2xl shadow-sm">
        <header className="text-center mb-8 animate-pulse">
          <div className="h-10 md:h-12 w-64 bg-primary/20 rounded-lg mx-auto mb-3"></div>
          <div className="h-6 w-96 max-w-full bg-muted/50 rounded-lg mx-auto mb-8"></div>
        </header>
        <div className="flex justify-center mt-10">
          <Icons.spinner className="h-10 w-10 text-primary animate-spin" />
        </div>
      </div>
    ),
  }
);

export default function PlannerPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center">
          <Icons.spinner className="h-10 w-10 text-primary animate-spin" />
        </div>
      }
    >
      <PlannerPageContent />
    </Suspense>
  );
}

