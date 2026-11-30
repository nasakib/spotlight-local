'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { ChevronDown, ChevronUp, Loader2, Sparkles, UserPlus } from 'lucide-react';

import { getSuggestedConnectionsAction, followAction } from '@/app/pulse/actions/connections';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { Carousel, CarouselContent, CarouselItem, CarouselNext, CarouselPrevious } from '@/components/ui/carousel';
import { Skeleton } from '@/components/ui/skeleton';
import { useToast } from '@/shared/hooks/use-toast';
import { useUser } from '@/shared/providers/firebase/provider';
import { useOptionalActor } from '@/shared/providers/actor-context';
import { cn } from '@/shared/utils';
import type { SuggestedConnection } from '@/services/server/social';

export function ConnectionCarousel({ className }: { className?: string }) {
  const { user } = useUser();
  const actorContext = useOptionalActor();
  const activeActor = actorContext?.activeActor;
  const { toast } = useToast();
  const isEligibleUser = !!user && !user.isAnonymous;

  const [suggestions, setSuggestions] = useState<SuggestedConnection[]>([]);
  const [hasLoadedSuggestions, setHasLoadedSuggestions] = useState(false);
  const [isExpanded, setIsExpanded] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [followingId, setFollowingId] = useState<string | null>(null);

  useEffect(() => {
    if (!isEligibleUser || activeActor?.type !== 'USER') {
      setSuggestions([]);
      setHasLoadedSuggestions(false);
      setIsExpanded(false);
      setIsLoading(false);
      setLoadError(null);
      return;
    }

    setSuggestions([]);
    setHasLoadedSuggestions(false);
    setIsExpanded(false);
    setIsLoading(false);
    setLoadError(null);
  }, [activeActor?.id, activeActor?.type, isEligibleUser]);

  const loadSuggestions = useCallback(async () => {
    if (!isEligibleUser || !user || activeActor?.type !== 'USER') {
      return;
    }

    setIsLoading(true);
    setLoadError(null);

    try {
      const idToken = await user.getIdToken();
      const result = await getSuggestedConnectionsAction(idToken);
      if (result.error) {
        throw new Error(result.error);
      }

      setSuggestions(result.suggestions || []);
      setHasLoadedSuggestions(true);
    } catch (error: unknown) {
      setSuggestions([]);
      setHasLoadedSuggestions(true);
      setLoadError(error instanceof Error ? error.message : 'Unable to load suggested connections right now.');
    } finally {
      setIsLoading(false);
    }
  }, [activeActor?.type, isEligibleUser, user]);

  const handleToggleSuggestions = async () => {
    if (isExpanded) {
      setIsExpanded(false);
      return;
    }

    setIsExpanded(true);

    if (!hasLoadedSuggestions && !isLoading) {
      await loadSuggestions();
    }
  };

  if (!isEligibleUser || activeActor?.type !== 'USER') {
    return null;
  }

  const handleFollowSuggestion = async (suggestionId: string) => {
    if (!user || activeActor.type !== 'USER') {
      return;
    }

    setFollowingId(suggestionId);
    try {
      const idToken = await user.getIdToken();
      const result = await followAction(idToken, activeActor.id, 'USER', suggestionId, 'USER');
      if (result.error) {
        throw new Error(result.error);
      }

      setSuggestions((currentSuggestions) => currentSuggestions.filter((suggestion) => suggestion.id !== suggestionId));
      toast({ title: 'Followed', description: 'This connection is now part of your network.' });
    } catch (error: unknown) {
      toast({
        title: 'Unable to follow',
        description: error instanceof Error ? error.message : 'Please try again.',
        variant: 'destructive',
      });
    } finally {
      setFollowingId(null);
    }
  };

  return (
    <section className={cn('w-full rounded-[2rem] border border-border/20 bg-card/80 p-5 shadow-sm', className)}>
      <div className="mb-5 flex items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-primary/10 text-primary">
            <Sparkles className="h-5 w-5" />
          </div>
          <div>
            <p className="text-[10px] uppercase tracking-widest text-muted-foreground">Second-Degree</p>
            <h2 className="text-lg font-black tracking-tight">People you may know</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Suggested users stay behind a toggle now, but the cached matching logic remains intact.
            </p>
          </div>
        </div>
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="rounded-full font-bold"
          onClick={() => void handleToggleSuggestions()}
          disabled={isLoading}
          aria-expanded={isExpanded}
        >
          {isLoading ? (
            <Loader2 className="mr-2 h-4 w-4 animate-spin" />
          ) : isExpanded ? (
            <ChevronUp className="mr-2 h-4 w-4" />
          ) : (
            <ChevronDown className="mr-2 h-4 w-4" />
          )}
          {isExpanded ? 'Hide suggestions' : hasLoadedSuggestions ? 'Show suggestions' : 'Load suggestions'}
        </Button>
      </div>

      {isExpanded && isLoading && (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
          <Skeleton className="h-40 rounded-[1.5rem]" />
          <Skeleton className="h-40 rounded-[1.5rem]" />
          <Skeleton className="h-40 rounded-[1.5rem]" />
        </div>
      )}

      {isExpanded && !isLoading && loadError && (
        <div className="rounded-[1.5rem] border border-destructive/20 bg-destructive/5 p-4 text-sm text-destructive">
          <p>{loadError}</p>
          <Button type="button" variant="outline" size="sm" className="mt-3 rounded-full font-bold" onClick={() => void loadSuggestions()}>
            Try again
          </Button>
        </div>
      )}

      {isExpanded && !isLoading && !loadError && suggestions.length === 0 && hasLoadedSuggestions && (
        <div className="rounded-[1.5rem] border border-border/20 bg-background/60 p-5 text-sm text-muted-foreground">
          No second-degree suggestions are ready right now. Check back later after your network grows.
        </div>
      )}

      {isExpanded && !isLoading && suggestions.length > 0 && (
        <Carousel opts={{ align: 'start', loop: false }} className="px-1">
          <CarouselContent>
            {suggestions.map((suggestion) => (
              <CarouselItem key={suggestion.id} className="md:basis-1/2 xl:basis-1/3">
                <div className="flex h-full flex-col justify-between rounded-[1.5rem] border border-border/20 bg-background/70 p-4 shadow-sm">
                  <div className="flex items-start gap-3">
                    <Link href={`/users/${suggestion.id}`} className="shrink-0">
                      <Avatar className="h-12 w-12 ring-2 ring-primary/10">
                        <AvatarImage src={suggestion.photoURL} alt={suggestion.name} />
                        <AvatarFallback className="bg-primary/10 text-primary font-bold">
                          {suggestion.name.charAt(0)}
                        </AvatarFallback>
                      </Avatar>
                    </Link>
                    <div className="min-w-0 flex-1">
                      <Link href={`/users/${suggestion.id}`} className="block font-black tracking-tight hover:text-primary transition-colors truncate">
                        {suggestion.name}
                      </Link>
                      {suggestion.username && (
                        <p className="truncate text-sm text-muted-foreground">@{suggestion.username}</p>
                      )}
                      <div className="mt-3 inline-flex items-center rounded-full border border-border/20 bg-primary/5 px-2.5 py-1 text-[10px] uppercase tracking-widest text-primary">
                        {suggestion.mutualCount} mutual connection{suggestion.mutualCount === 1 ? '' : 's'}
                      </div>
                    </div>
                  </div>

                  <Button
                    type="button"
                    className="mt-5 rounded-full font-bold"
                    onClick={() => handleFollowSuggestion(suggestion.id)}
                    disabled={followingId === suggestion.id}
                  >
                    {followingId === suggestion.id ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <UserPlus className="mr-2 h-4 w-4" />}
                    Follow
                  </Button>
                </div>
              </CarouselItem>
            ))}
          </CarouselContent>
          <CarouselPrevious className="-left-3 top-[46%] bg-background/95 border-border/30" />
          <CarouselNext className="-right-3 top-[46%] bg-background/95 border-border/30" />
        </Carousel>
      )}
    </section>
  );
}
