
'use client';

import { useState, useEffect, useCallback } from 'react';
import type { Recommendation } from '@/lib/types';
import { useAsyncFlow } from '@/shared/hooks/use-async-flow';
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from '@/components/ui/accordion';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { formatDistanceToNow } from 'date-fns';
import Image from 'next/image';
import { Camera, Video, MessageSquare, StickyNote, Users } from 'lucide-react';

async function fetchRecommendations(placeId: string): Promise<Recommendation[]> {
  const url = `/api/recommendations/${encodeURIComponent(placeId)}`;
  console.log('Fetching recommendations from:', url);
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error('Failed to fetch tribe recommendations.');
  }
  const data = await response.json();
  return data.recommendations ?? [];
}

export default function TribeContent({ placeId }: { placeId: string }) {
  const [recommendations, setRecommendations] = useState<Recommendation[]>([]);
  const [error, setError] = useState<string | null>(null);

  const onError = useCallback((err: Error) => {
    console.error('[Tribe] Failed to load recommendations', err);
    setError('Tribe recommendations are unavailable right now.');
  }, []);

  const { run: runFetch, isLoading } = useAsyncFlow(fetchRecommendations, {
    onError,
  });

  useEffect(() => {
    if (!placeId) return;

    const loadRecommendations = async () => {
      setError(null);
      const result = await runFetch(placeId);
      if (result) {
        setRecommendations(result);
      }
    };

    loadRecommendations();
  }, [placeId, runFetch]);

  if (isLoading) {
    return <TribeContentSkeleton />;
  }

  if (error) {
    return (
      <div className="text-center text-sm text-muted-foreground py-4">
        {error}
      </div>
    );
  }

  if (recommendations.length === 0) {
    return (
      <div className="text-center text-sm text-muted-foreground py-4">
        Be the first to add a recommendation!
      </div>
    );
  }

  return (
    <Accordion type="single" collapsible className="w-full">
      <AccordionItem value="item-1">
        <AccordionTrigger>
          <div className="flex items-center gap-2 font-semibold text-foreground">
            <Users className="h-5 w-5" />
            <h3>Tribe Contributions ({recommendations.length})</h3>
          </div>
        </AccordionTrigger>
        <AccordionContent>
          <div className="space-y-4 pt-2">
            {recommendations.map((rec) => (
              <Card key={rec.id} className="bg-muted">
                <CardHeader>
                  <div className="flex items-center gap-3">
                    <Avatar className="h-10 w-10">
                      <AvatarImage src={rec.userPhotoURL ?? ''} alt={rec.userName} />
                      <AvatarFallback>{rec.userName.charAt(0)}</AvatarFallback>
                    </Avatar>
                    <div>
                      <CardTitle className="text-base">{rec.userName}</CardTitle>
                      <CardDescription className="text-xs">
                        {rec.createdAt ? formatDistanceToNow(new Date(rec.createdAt), { addSuffix: true }) : ''}
                      </CardDescription>
                    </div>
                  </div>
                </CardHeader>
                <CardContent className="space-y-4">
                  {rec.review && (
                    <p className="text-sm italic flex items-start gap-2">
                       <MessageSquare className="h-4 w-4 mt-0.5 shrink-0" />
                       <span>&quot;{rec.review}&quot;</span>
                    </p>
                  )}
                  {rec.notes && (
                     <p className="text-sm bg-background p-2 rounded-md flex items-start gap-2 border">
                       <StickyNote className="h-4 w-4 mt-0.5 shrink-0" />
                       <span>{rec.notes}</span>
                     </p>
                  )}
                  {rec.photos && rec.photos.length > 0 && (
                    <div>
                      <h4 className="font-semibold text-sm mb-2 flex items-center gap-2"><Camera className="h-4 w-4" /> Photos</h4>
                      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                        {rec.photos.map((url, i) => (
                          <a href={url} target="_blank" rel="noopener noreferrer" key={i}>
                            <Image src={url} alt={`Photo ${i+1}`} width={150} height={150} className="rounded-md aspect-square object-cover" />
                          </a>
                        ))}
                      </div>
                    </div>
                  )}
                  {rec.videos && rec.videos.length > 0 && (
                     <div>
                      <h4 className="font-semibold text-sm mb-2 flex items-center gap-2"><Video className="h-4 w-4" /> Videos</h4>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        {rec.videos.map((url, i) => (
                          <video key={i} controls src={url} className="rounded-md w-full" />
                        ))}
                      </div>
                    </div>
                  )}
                </CardContent>
              </Card>
            ))}
          </div>
        </AccordionContent>
      </AccordionItem>
    </Accordion>
  );
}

function TribeContentSkeleton() {
    return (
        <div className="space-y-2 pt-4">
            <Skeleton className="h-8 w-1/2" />
            <Skeleton className="h-16 w-full" />
        </div>
    )
}

