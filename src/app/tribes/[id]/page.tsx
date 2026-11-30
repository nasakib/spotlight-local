import { Metadata } from 'next';
import { getTribeById } from '@/services/server/social';
import { Suspense } from 'react';
import dynamic from 'next/dynamic';
import { Icons } from '@/components/icons';

const TribePageClient = dynamic(() => import('./tribe-page-client'), {
  loading: () => (
    <div className="flex flex-col w-full min-h-[calc(100vh-2rem)] items-center justify-center">
      <Icons.spinner className="h-10 w-10 text-primary animate-spin" />
    </div>
  ),
});

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  try {
    const tribe = await getTribeById(id);
    if (!tribe) return { title: 'Tribe Not Found' };
    return {
      title: `${tribe.name} | Spotlight Local`,
      description: tribe.description || `Join ${tribe.name} on Spotlight Local.`,
    };
  } catch {
    return { title: 'Tribe' };
  }
}

export default async function TribePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  
  try {
    const tribe = await getTribeById(id);

    if (!tribe) {
      return (
        <div className="flex flex-col items-center justify-center min-h-[50vh] p-4 text-center">
          <h1 className="text-2xl font-bold mb-2">Tribe Not Found</h1>
          <p className="text-muted-foreground">The tribe you are looking for does not exist or has been deleted.</p>
        </div>
      );
    }

    return (
      <Suspense fallback={
        <div className="flex flex-col w-full min-h-[calc(100vh-2rem)] items-center justify-center">
          <Icons.spinner className="h-10 w-10 text-primary animate-spin" />
        </div>
      }>
        <TribePageClient initialTribe={tribe} />
      </Suspense>
    );
  } catch {
    return (
      <div className="flex flex-col items-center justify-center min-h-[50vh] p-4 text-center">
        <h1 className="text-2xl font-bold mb-2">Error Loading Tribe</h1>
        <p className="text-muted-foreground">Please try again later.</p>
      </div>
    );
  }
}