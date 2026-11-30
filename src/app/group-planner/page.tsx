import { Suspense } from 'react';
import dynamic from 'next/dynamic';
import { Icons } from '@/components/icons';

const GroupPlannerClient = dynamic(() => import('@/features/planner/components/group-planner-client').then(mod => mod.GroupPlannerClient), {
  loading: () => (
    <div className="flex flex-col w-full min-h-[calc(100vh-2rem)] items-center justify-center">
      <Icons.spinner className="h-10 w-10 text-primary animate-spin" />
    </div>
  ),
});

export const metadata = {
  title: 'Group Planner | Spotlight Local',
  description: 'Plan the perfect group outing with AI.',
};

export default function GroupPlannerPage() {
  return (
    <Suspense fallback={
      <div className="flex flex-col w-full min-h-[calc(100vh-2rem)] items-center justify-center">
        <Icons.spinner className="h-10 w-10 text-primary animate-spin" />
      </div>
    }>
      <GroupPlannerClient />
    </Suspense>
  );
}

