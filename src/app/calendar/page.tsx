import type { Metadata } from 'next';
import { Suspense } from 'react';
import dynamic from 'next/dynamic';
import { Icons } from '@/components/icons';

const CalendarPageClient = dynamic(() => import('@/features/calendar/components/calendar-page-client'), {
  loading: () => (
    <div className="flex flex-col w-full max-w-5xl mx-auto min-h-[calc(100vh-2rem)] my-2 sm:my-4 px-4 py-8 items-center justify-center">
      <Icons.spinner className="h-10 w-10 text-primary animate-spin" />
    </div>
  ),
});

export const metadata: Metadata = {
  title: 'Calendar | Spotlight Local',
  description: 'View your plans and events on a calendar. Export to iCal or Google Calendar.',
};

export default function CalendarPage() {
  return (
    <Suspense fallback={
      <div className="flex flex-col w-full min-h-[calc(100vh-2rem)] items-center justify-center">
        <Icons.spinner className="h-10 w-10 text-primary animate-spin" />
      </div>
    }>
      <CalendarPageClient />
    </Suspense>
  );
}

