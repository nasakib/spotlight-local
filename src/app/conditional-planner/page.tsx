import { Suspense } from 'react';
import dynamic from 'next/dynamic';
import { Icons } from '@/components/icons';

const ConditionalPlannerClient = dynamic(() => import('@/features/planner/components/conditional-planner-client').then(mod => mod.ConditionalPlannerClient), {
  loading: () => (
    <div className="flex flex-col w-full min-h-[calc(100vh-2rem)] items-center justify-center">
      <Icons.spinner className="h-10 w-10 text-primary animate-spin" />
    </div>
  ),
});

export const metadata = {
  title: 'Conditional Planner | Spotlight Local',
  description: 'Set your perfect conditions, and let the AI generate creative ideas.',
};

export default function ConditionalPlannerPage() {
  return (
    <Suspense fallback={
      <div className="flex flex-col w-full min-h-[calc(100vh-2rem)] items-center justify-center">
        <Icons.spinner className="h-10 w-10 text-primary animate-spin" />
      </div>
    }>
      <ConditionalPlannerClient />
    </Suspense>
  );
}

