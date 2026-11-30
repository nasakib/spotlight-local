import { Suspense } from 'react';
import dynamic from 'next/dynamic';
import { Icons } from '@/components/icons';

const MessagesPageClient = dynamic(() => import('@/features/messaging/components/messages-page-client').then(mod => mod.MessagesPageClient), {
  loading: () => (
    <div className="flex flex-col w-full max-w-5xl mx-auto min-h-[calc(100vh-2rem)] my-2 sm:my-4 px-4 py-8 items-center justify-center">
      <Icons.spinner className="h-10 w-10 text-primary animate-spin" />
    </div>
  ),
});

export const metadata = {
  title: 'Messages | Spotlight Local',
  description: 'Your direct messages and group chats.',
};

export default function MessagesPage() {
  return (
    <Suspense fallback={
      <div className="flex flex-col w-full min-h-[calc(100vh-2rem)] items-center justify-center">
        <Icons.spinner className="h-10 w-10 text-primary animate-spin" />
      </div>
    }>
      <MessagesPageClient />
    </Suspense>
  );
}

