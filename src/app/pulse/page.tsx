
'use client';

import { Suspense } from 'react';
import dynamic from 'next/dynamic';
import { Icons } from '@/components/icons';
import { ComingSoon } from '@/components/coming-soon';

const PulsePageContent = dynamic(() => import('@/features/pulse').then(mod => mod.PulsePageContent), {
  loading: () => (
    <div className="flex flex-col w-full max-w-5xl mx-auto min-h-[calc(100vh-2rem)] my-2 sm:my-4 px-4 py-8 items-center justify-center">
      <Icons.spinner className="h-10 w-10 text-primary animate-spin" />
    </div>
  ),
});

export default function PulsePage() {
  return (
    <Suspense fallback={
      <div className="flex flex-col w-full min-h-[calc(100vh-2rem)] items-center justify-center">
        <Icons.spinner className="h-10 w-10 text-primary animate-spin" />
      </div>
    }>
      <div className="w-full max-w-7xl mx-auto flex flex-col">
          <ComingSoon
            className="my-2"
            title="Wearables and the Connectome are coming soon"
            body="We are rebuilding the wearable layer around opt-in, anonymized signals, so live local vibe maps and device-paired perks are paused for now."
            bullet="Posts, plans, tribes and the AI concierge are all still here."
          />
          <PulsePageContent />
      </div>
    </Suspense>
  );
}


