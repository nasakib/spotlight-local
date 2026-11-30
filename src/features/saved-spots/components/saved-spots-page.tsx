'use client';

import { useState, useEffect, useCallback } from 'react';
import { useUser } from '@/shared/providers/firebase';
import type { Establishment } from '@/lib/types';
import { SavedSpotCard } from './saved-spot-card';
import { SkeletonCard } from '@/components/skeleton-card';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { HeartCrack } from 'lucide-react';
import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { useToast } from '@/shared/hooks/use-toast';
import { useAsyncFlow } from '@/shared/hooks/use-async-flow';
import { getSavedSpotsAction, deleteSavedSpotAction } from '@/app/saved/actions';

export const SavedSpotsPageContent = () => {
  const { user, loading: authLoading } = useUser();

  const isAuthenticatedMember = !!user && !user.isAnonymous;

  if (authLoading) {
    return (
      <div className="flex flex-col w-full max-w-5xl mx-auto min-h-[calc(100vh-2rem)] my-2 sm:my-4 px-4 py-8 sm:px-8 border border-border/20 rounded-2xl sm:rounded-3xl bg-background/80 backdrop-blur-2xl overflow-hidden shadow-sm">
        <header className="text-center mb-10">
          <h1 className="text-3xl md:text-4xl font-bold tracking-tight text-primary">Saved Spots</h1>
          <p className="mt-3 text-lg text-muted-foreground">Your collection of favorite local finds.</p>
        </header>
        <div className="space-y-4">
          <SkeletonCard />
          <SkeletonCard />
          <SkeletonCard />
        </div>
      </div>
    );
  }

  if (!isAuthenticatedMember) {
    return (
      <div className="flex flex-col w-full max-w-5xl mx-auto min-h-[calc(100vh-2rem)] my-2 sm:my-4 px-4 py-16 sm:px-8 text-center space-y-6 border border-border/20 rounded-2xl sm:rounded-3xl bg-background/80 backdrop-blur-2xl overflow-hidden shadow-sm">
        <header className="space-y-3">
          <h1 className="text-3xl md:text-4xl font-bold tracking-tight">Save your favorite spots</h1>
          <p className="text-muted-foreground text-lg">
            Saving and syncing spots across devices is a members-only feature. Create a free account to start a collection.
          </p>
        </header>
        <Button asChild size="lg" className="w-full sm:w-auto">
          <Link href="/signin?redirect=/saved">Sign in to continue</Link>
        </Button>
      </div>
    );
  }

  return <SavedSpotsContent user={user!} />;
};

function SavedSpotsContent({ user }: { user: import('firebase/auth').User }) {
  const userId = user.uid;
  const { toast } = useToast();
  const [savedSpots, setSavedSpots] = useState<Establishment[] | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadSpots = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    const result = await getSavedSpotsAction(userId);
    if (result.error) {
      setError(result.error);
    } else {
      setSavedSpots(result.spots ?? []);
    }
    setIsLoading(false);
  }, [userId]);

  useEffect(() => {
    void loadSpots();
  }, [loadSpots]);

  const { run: runDeleteSpot } = useAsyncFlow(
    async (spotId: string) => {
      const idToken = await user.getIdToken();
      const result = await deleteSavedSpotAction(idToken, userId, spotId);
      if (!result.success) {
        throw new Error(result.error || 'Failed to delete spot.');
      }
      setSavedSpots((prev) => prev?.filter((s) => s.id !== spotId) ?? null);
      toast({
        title: 'Spot Deleted',
        description: 'The spot has been removed from your saved list.',
      });
    },
    {
      onError: (error) => {
        toast({
          title: 'Error Deleting Spot',
          description: error.message,
          variant: 'destructive',
        });
      },
    }
  );

  const handleDeleteSpot = (spotId: string) => {
    void runDeleteSpot(spotId);
  };

  if (isLoading) {
    return (
      <div className="flex flex-col w-full max-w-5xl mx-auto min-h-[calc(100vh-2rem)] my-2 sm:my-4 px-4 py-8 sm:px-8 border border-border/20 rounded-2xl sm:rounded-3xl bg-background/80 backdrop-blur-2xl overflow-hidden shadow-sm">
        <header className="text-center mb-10">
          <h1 className="text-3xl md:text-4xl font-bold tracking-tight text-primary">Saved Spots</h1>
          <p className="mt-3 text-lg text-muted-foreground">Your collection of favorite local finds.</p>
        </header>
        <div className="space-y-4">
          <SkeletonCard />
          <SkeletonCard />
          <SkeletonCard />
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col w-full max-w-5xl mx-auto min-h-[calc(100vh-2rem)] my-2 sm:my-4 px-4 py-8 sm:px-8 border border-border/20 rounded-2xl sm:rounded-3xl bg-background/80 backdrop-blur-2xl overflow-hidden shadow-sm">
      <header className="text-center mb-10">
        <h1 className="text-3xl md:text-4xl font-bold tracking-tight text-primary">Saved Spots</h1>
        <p className="mt-3 text-lg text-muted-foreground">Your collection of favorite local finds.</p>
      </header>

      {error ? (
        <Alert variant="destructive" className="animate-fade-in-up">
          <AlertTitle>Error</AlertTitle>
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      ) : savedSpots && savedSpots.length > 0 ? (
        <div className="space-y-4">
          {savedSpots.map((spot) => (
            <SavedSpotCard key={spot.placeId || spot.name} spot={spot} onDelete={handleDeleteSpot} />
          ))}
        </div>
      ) : (
        <div className="text-center py-10 animate-fade-in-up">
          <HeartCrack className="mx-auto h-12 w-12 text-muted-foreground" />
          <h2 className="mt-4 text-2xl font-semibold">No Saved Spots Yet</h2>
          <p className="mt-2 text-muted-foreground">Start searching and save your favorite places to see them here.</p>
          <Button asChild className="mt-6">
            <Link href="/search">Start Searching</Link>
          </Button>
        </div>
      )}
    </div>
  );
}

