import { getAdminFirestore } from '@/lib/firebase-server';
import { batchGetUsers } from '@/services/server/social/users';
import { notFound } from 'next/navigation';
import { Suspense } from 'react';
import dynamic from 'next/dynamic';
import { Icons } from '@/components/icons';

const UserProfileClient = dynamic(() => import('./user-profile-client'), {
  loading: () => (
    <div className="flex flex-col w-full min-h-[calc(100vh-2rem)] items-center justify-center">
      <Icons.spinner className="h-10 w-10 text-primary animate-spin" />
    </div>
  ),
});

export default async function UserProfilePage({ params }: { params: Promise<{ id: string }> }) {
  const resolvedParams = await params;
  const db = await getAdminFirestore();
  const userMap = await batchGetUsers(db, [resolvedParams.id]);
  const userProfile = userMap.get(resolvedParams.id);

  if (!userProfile) {
    notFound();
  }

  return (
    <Suspense fallback={
      <div className="flex flex-col w-full min-h-[calc(100vh-2rem)] items-center justify-center">
        <Icons.spinner className="h-10 w-10 text-primary animate-spin" />
      </div>
    }>
      <UserProfileClient 
        userId={resolvedParams.id} 
        profile={JSON.parse(JSON.stringify(userProfile))} 
      />
    </Suspense>
  );
}
