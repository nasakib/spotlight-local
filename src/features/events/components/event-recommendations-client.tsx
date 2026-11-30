'use client';

import { useState, useEffect, useCallback } from 'react';
import { useUser } from '@/shared/providers/firebase/provider';
import { useRouter, useSearchParams } from 'next/navigation';
import { useToast } from '@/shared/hooks/use-toast';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { Calendar, CalendarPlus, Sparkles, MapPin, Ticket, Loader2, Radio, Users, ExternalLink } from 'lucide-react';
import type { TribeEvent } from '@/lib/types';
import type { CalendarEntry } from '@/features/calendar/types';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import Link from 'next/link';
import { getPublicEventsAction, getFeaturedEventsAction } from '@/app/events/actions';
import { createEventFeatureCheckoutAction } from '@/app/events/actions';
import { addCustomEventAction, getCalendarEntriesAction } from '@/app/calendar/actions';
import { useGuestActionGuard } from '@/shared/hooks/use-guest-action-guard';
import { resolveCalendarDate } from '../utils/calendar-date';
import { getEventCalendarSignal, type EventCalendarSignal } from '../utils/calendar-signals';
import { useLocation } from '@/shared/hooks/use-location';

interface UserCoordinates {
  latitude: number;
  longitude: number;
}

function getBuddyCalendarLabel(signal: EventCalendarSignal): string {
  if (signal.buddyCount <= 0) {
    return '';
  }

  if (signal.buddyCount === 1) {
    return `${signal.buddyNames[0] || '1 buddy'} has this on their calendar`;
  }

  if (signal.buddyNames.length >= 2) {
    return `${signal.buddyNames[0]} +${signal.buddyCount - 1} buddies have this on their calendar`;
  }

  return `${signal.buddyCount} buddies have this on their calendar`;
}

function getLivePulseDescription(
  event: TribeEvent,
  signal: EventCalendarSignal,
  hasUserCoordinates: boolean,
): string {
  const details: string[] = [
    hasUserCoordinates
      ? `${event.title} is bubbling near you right now.`
      : `${event.title} is one of the strongest live signals on the board right now.`,
  ];

  if (signal.isOnOwnCalendar) {
    details.push('It is already on your calendar.');
  }

  if (signal.buddyCount > 0) {
    details.push(`${getBuddyCalendarLabel(signal)}.`);
  }

  return details.join(' ');
}

export default function EventRecommendationsClient() {
  const { user } = useUser();
  const router = useRouter();
  const { toast } = useToast();
  const searchParams = useSearchParams();
  const { requireMember, guestDialog } = useGuestActionGuard();

  const [publicEvents, setPublicEvents] = useState<TribeEvent[]>([]);
  const [featuredEvents, setFeaturedEvents] = useState<TribeEvent[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [isCheckingOut, setIsCheckingOut] = useState<string | null>(null);
  const [isAddingToCalendar, setIsAddingToCalendar] = useState<string | null>(null);
  const [calendarEntries, setCalendarEntries] = useState<CalendarEntry[]>([]);
  const [failedImages, setFailedImages] = useState<Set<string>>(new Set());
  const { location: sharedLocation } = useLocation();
  const [userCoordinates, setUserCoordinates] = useState<UserCoordinates | null>(null);

  useEffect(() => {
    if (searchParams.get('success')) {
      toast({ title: 'Success!', description: 'Your event is now featured!' });
      window.history.replaceState(null, '', '/events');
    }
    if (searchParams.get('canceled')) {
      toast({ title: 'Canceled', description: 'Your payment was canceled.', variant: 'destructive' });
      window.history.replaceState(null, '', '/events');
    }
  }, [searchParams, toast]);

  // Sequential loading: featured first, then public
  const loadEvents = useCallback(async (lat?: number, lng?: number) => {
    setIsLoading(true);
    setLoadError(null);
    try {
      const featuredRes = await getFeaturedEventsAction();
      setFeaturedEvents(featuredRes.events || []);

      const publicRes = await getPublicEventsAction(lat, lng);
      if (publicRes.error) {
        setLoadError(publicRes.error);
      }
      setPublicEvents(publicRes.events || []);
    } catch (error) {
        console.error("Failed to load events", error);
        setLoadError('Failed to load events. Please try again.');
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    if (sharedLocation) {
      setUserCoordinates({
        latitude: sharedLocation.latitude,
        longitude: sharedLocation.longitude,
      });
      loadEvents(sharedLocation.latitude, sharedLocation.longitude);
    }
  }, [sharedLocation, loadEvents]);

  useEffect(() => {
    let isCancelled = false;

    const loadCalendarEntries = async () => {
      if (!user || user.isAnonymous) {
        if (!isCancelled) {
          setCalendarEntries([]);
        }
        return;
      }

      try {
        const idToken = await user.getIdToken();
        const result = await getCalendarEntriesAction(idToken);

        if (!isCancelled) {
          setCalendarEntries(result.entries || []);
        }
      } catch (error) {
        console.error('Failed to load calendar event signals', error);
        if (!isCancelled) {
          setCalendarEntries([]);
        }
      }
    };

    void loadCalendarEntries();

    return () => {
      isCancelled = true;
    };
  }, [user]);

  const handleFeatureEvent = async (eventId: string) => {
      if (!user) {
          router.push('/signin?redirect=/events');
          return;
      }
      setIsCheckingOut(eventId);
      try {
        const idToken = await user.getIdToken();
        const result = await createEventFeatureCheckoutAction(idToken, eventId, user.uid, 15);
          if (result.error) throw new Error(result.error);
          
          if (result.url) {
              window.location.href = result.url;
          }
      } catch (e: unknown) {
          toast({ title: 'Checkout Failed', description: e instanceof Error ? e.message : 'Unknown error', variant: 'destructive' });
          setIsCheckingOut(null);
      }
  };

  const handleAddToCalendar = async (event: TribeEvent) => {
    if (!requireMember({
      title: 'Create an account to save events',
      description: 'Guests can browse local events, but saving them to your calendar requires a full account.',
      redirectTo: '/events',
    })) {
      return;
    }

    if (!user || user.isAnonymous) {
      return;
    }

    setIsAddingToCalendar(event.id);
    try {
      const idToken = await user.getIdToken();
      const startDate = resolveCalendarDate(event.date);
      const endDate = new Date(startDate.getTime() + 2 * 60 * 60 * 1000);
      const result = await addCustomEventAction(idToken, {
        title: event.title,
        description: event.description,
        date: startDate.toISOString(),
        endDate: endDate.toISOString(),
        location: event.location,
        venue: event.venue,
        ticketUrl: event.externalUrl,
        visibility: 'private',
        linkedEventId: event.id,
      });
      if (result.error) {
        throw new Error(result.error);
      }

      setCalendarEntries((previousEntries) => {
        if (getEventCalendarSignal(event, previousEntries, user.uid).isOnOwnCalendar) {
          return previousEntries;
        }

        return [
          ...previousEntries,
          {
            id: `custom_${result.id || event.id}`,
            title: event.title,
            description: event.description,
            date: startDate.toISOString(),
            endDate: endDate.toISOString(),
            location: event.location,
            venue: event.venue,
            type: 'event',
            source: 'custom_event',
            sourceId: result.id,
            visibility: 'private',
            isPrivate: true,
            linkedEventId: event.id,
          },
        ];
      });

      toast({ title: 'Added to calendar', description: `${event.title} is now in My Calendar.` });
    } catch (error: unknown) {
      toast({
        title: 'Calendar save failed',
        description: error instanceof Error ? error.message : 'Unable to save this event right now.',
        variant: 'destructive',
      });
    } finally {
      setIsAddingToCalendar(null);
    }
  };

    const getEventImageSrc = (imageUrl?: string) => {
    if (!imageUrl) return null;
    // Route through our image proxy to avoid third-party hotlink/cors quirks.
    return `/api/place-photo?url=${encodeURIComponent(imageUrl)}`;
    };

    const handleImageError = (eventId: string) => {
    setFailedImages((prev) => new Set(prev).add(eventId));
    };

    const getCalendarSignalForEvent = (event: TribeEvent) => (
      getEventCalendarSignal(event, calendarEntries, user?.uid)
    );

    const boardEvents: TribeEvent[] = [];
    const seenEventIds = new Set<string>();
    [...featuredEvents, ...publicEvents].forEach((event) => {
      if (seenEventIds.has(event.id)) {
        return;
      }

      seenEventIds.add(event.id);
      boardEvents.push(event);
    });

    const pulseEvent = boardEvents.find((event) => {
      const signal = getCalendarSignalForEvent(event);
      return signal.isOnOwnCalendar || signal.buddyCount > 0;
    }) || featuredEvents[0] || publicEvents[0] || null;
    const pulseSignal = pulseEvent ? getCalendarSignalForEvent(pulseEvent) : null;

    const EventCard = ({ event, isFeatured }: { event: TribeEvent, isFeatured?: boolean }) => {
      const imageSrc = failedImages.has(event.id) ? null : getEventImageSrc(event.imageUrl);
      const calendarSignal = getCalendarSignalForEvent(event);
      const isOnOwnCalendar = calendarSignal.isOnOwnCalendar;
      const buddyCalendarLabel = getBuddyCalendarLabel(calendarSignal);

      return (
      <Card className={`overflow-hidden transition-all duration-300 flex flex-col justify-between h-full ${isFeatured ? 'border-primary/50 shadow-md bg-primary/5' : 'hover:border-primary/30'}`}>
        <div>
        {imageSrc && (
              <div className="h-40 w-full relative overflow-hidden">
                  {event.externalUrl ? (
                    <a href={event.externalUrl} target="_blank" rel="noopener noreferrer" className="block w-full h-full">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={imageSrc}
                        alt={event.title}
                        className="w-full h-full object-cover hover:scale-105 transition-transform duration-500"
                        loading="lazy"
                        onError={() => handleImageError(event.id)}
                      />
                    </a>
                  ) : (
                    /* eslint-disable-next-line @next/next/no-img-element */
                    <img
                      src={imageSrc}
                      alt={event.title}
                      className="w-full h-full object-cover"
                      loading="lazy"
                      onError={() => handleImageError(event.id)}
                    />
                  )}
                  {isFeatured && (
                      <div className="absolute top-2 right-2 bg-background text-primary text-[10px] font-black uppercase px-2.5 py-1 rounded-full shadow-sm flex items-center gap-1.5 border border-primary/20">
                          <Sparkles className="h-3 w-3" /> Featured
                      </div>
                  )}
              </div>
          )}
        <CardHeader className={imageSrc ? "pt-4 pb-2" : "pb-2"}>
              <div className="flex justify-between items-start gap-2">
                  <CardTitle className="text-xl font-bold leading-tight">
                    {event.externalUrl ? (
                      <a href={event.externalUrl} target="_blank" rel="noopener noreferrer" className="hover:text-primary hover:underline transition-colors inline-flex items-center gap-1">
                        {event.title}
                        <ExternalLink className="h-4 w-4 shrink-0 text-muted-foreground" />
                      </a>
                    ) : (
                      event.title
                    )}
                  </CardTitle>
            {!imageSrc && isFeatured && (
                      <div className="bg-primary/10 text-primary text-[10px] font-black uppercase px-2.5 py-1 rounded-full flex items-center gap-1 shrink-0">
                          <Sparkles className="h-3 w-3" /> Featured
                      </div>
                  )}
              </div>
              <CardDescription className="line-clamp-2 mt-2 font-medium">{event.description}</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4 pt-2">
              <div className="space-y-2 text-sm text-muted-foreground">
                  <div className="flex items-center gap-2">
                      <Calendar className="h-4 w-4 shrink-0 text-foreground/70" />
                      <span className="font-medium text-foreground/90">{event.date}</span>
                  </div>
                  <div className="flex items-center gap-2">
                      <MapPin className="h-4 w-4 shrink-0 text-foreground/70" />
                      <span className="font-medium text-foreground/90">{event.venue}</span>
                  </div>
              </div>

              {(isOnOwnCalendar || calendarSignal.buddyCount > 0) && (
                <div className="flex flex-wrap gap-2">
                  {isOnOwnCalendar && (
                    <Badge variant="secondary" className="bg-primary/10 text-primary hover:bg-primary/10">
                      On your calendar
                    </Badge>
                  )}
                  {calendarSignal.buddyCount > 0 && (
                    <Badge variant="outline" className="border-emerald-500/30 text-emerald-600">
                      <Users className="mr-1 h-3 w-3" />
                      {buddyCalendarLabel}
                    </Badge>
                  )}
                </div>
              )}
          </CardContent>
        </div>

        <CardContent className="pt-0 pb-6">
              {!isFeatured && (
                  <div className="grid grid-cols-1 gap-2">
                    {event.externalUrl && (
                      <Button
                        asChild
                        variant="default"
                        size="sm"
                        className="w-full font-bold bg-primary hover:bg-primary/90 text-primary-foreground flex items-center justify-center gap-2"
                      >
                        <a href={event.externalUrl} target="_blank" rel="noopener noreferrer">
                          <Ticket className="h-4 w-4" />
                          Buy Tickets
                        </a>
                      </Button>
                    )}
                    <Button 
                      variant="outline" 
                      size="sm" 
                      className="w-full font-bold border-primary/30 text-primary hover:bg-primary hover:text-primary-foreground transition-all"
                      onClick={() => handleFeatureEvent(event.id)}
                      disabled={isCheckingOut === event.id}
                    >
                        {isCheckingOut === event.id ? (
                            <Loader2 className="h-4 w-4 animate-spin mr-2" />
                        ) : (
                            <Sparkles className="h-4 w-4 mr-2" />
                        )}
                        Feature this Event ($15)
                    </Button>
                    <Button
                      variant={isOnOwnCalendar ? 'outline' : 'secondary'}
                      size="sm"
                      className="w-full font-bold"
                      onClick={() => handleAddToCalendar(event)}
                      disabled={isAddingToCalendar === event.id || isOnOwnCalendar}
                    >
                      {isAddingToCalendar === event.id ? (
                        <Loader2 className="h-4 w-4 animate-spin mr-2" />
                      ) : (
                        <CalendarPlus className="h-4 w-4 mr-2" />
                      )}
                      {isOnOwnCalendar ? 'On My Calendar' : 'Add to My Calendar'}
                    </Button>
                  </div>
              )}

              {isFeatured && (
                  <div className="grid grid-cols-1 gap-2">
                    {event.externalUrl && (
                      <Button
                        asChild
                        variant="default"
                        size="sm"
                        className="w-full font-bold bg-primary hover:bg-primary/90 text-primary-foreground flex items-center justify-center gap-2"
                      >
                        <a href={event.externalUrl} target="_blank" rel="noopener noreferrer">
                          <Ticket className="h-4 w-4" />
                          Buy Tickets
                        </a>
                      </Button>
                    )}
                    <Button
                      variant={isOnOwnCalendar ? 'outline' : 'secondary'}
                      size="sm"
                      className="w-full font-bold"
                      onClick={() => handleAddToCalendar(event)}
                      disabled={isAddingToCalendar === event.id || isOnOwnCalendar}
                    >
                      {isAddingToCalendar === event.id ? (
                        <Loader2 className="h-4 w-4 animate-spin mr-2" />
                      ) : (
                        <CalendarPlus className="h-4 w-4 mr-2" />
                      )}
                      {isOnOwnCalendar ? 'On My Calendar' : 'Add to My Calendar'}
                    </Button>
                  </div>
              )}
        </CardContent>
      </Card>
          );
          };

  return (
    <>
    <div className="w-full max-w-5xl mx-auto px-4 py-8 sm:py-12">
      <header className="mb-12">
        <h1 className="text-3xl md:text-5xl font-black tracking-tight text-foreground flex items-center gap-3">
          <Ticket className="h-8 w-8 md:h-10 md:w-10 text-primary" />
          Tribe Events
        </h1>
        <p className="mt-4 text-lg text-muted-foreground max-w-2xl font-medium">
          Discover what&apos;s happening around town. Find live music, food festivals, tech meetups, and more. 
          Want your event to stand out? <span className="text-primary font-bold">Feature it.</span>
        </p>
      </header>

      {!isLoading && pulseEvent && pulseSignal && (
        <section className="mb-10">
          <Card className="overflow-hidden border-primary/20 bg-gradient-to-r from-primary/10 via-background to-emerald-500/10 shadow-sm">
            <CardContent className="flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between">
              <div className="space-y-3">
                <div className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.24em] text-muted-foreground">
                  <span className="h-2.5 w-2.5 rounded-full bg-emerald-500 animate-pulse" />
                  <Radio className="h-3.5 w-3.5 text-emerald-500" />
                  Live Pulse
                </div>
                <div>
                  <h2 className="text-2xl font-black tracking-tight text-foreground">{pulseEvent.title}</h2>
                  <p className="mt-2 max-w-2xl text-sm font-medium text-muted-foreground">
                    {getLivePulseDescription(pulseEvent, pulseSignal, !!userCoordinates)}
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  {pulseSignal.isOnOwnCalendar && (
                    <Badge variant="secondary" className="bg-primary/10 text-primary hover:bg-primary/10">
                      On your calendar
                    </Badge>
                  )}
                  {pulseSignal.buddyCount > 0 && (
                    <Badge variant="outline" className="border-emerald-500/30 text-emerald-600">
                      <Users className="mr-1 h-3 w-3" />
                      {getBuddyCalendarLabel(pulseSignal)}
                    </Badge>
                  )}
                  {userCoordinates && (
                    <Badge variant="outline" className="border-primary/20 text-foreground/80">
                      Location-aware
                    </Badge>
                  )}
                </div>
              </div>

              <div className="rounded-2xl border border-border/50 bg-background/80 px-4 py-3 text-sm shadow-sm">
                <div className="font-bold text-foreground">{pulseEvent.date}</div>
                <div className="mt-1 flex items-center gap-2 text-muted-foreground">
                  <MapPin className="h-4 w-4 shrink-0 text-foreground/70" />
                  <span>{pulseEvent.venue}</span>
                </div>
              </div>
            </CardContent>
          </Card>
        </section>
      )}

       {!user && (
         <Alert className="mb-10 bg-primary/5 border-primary/20">
            <Sparkles className="h-4 w-4 text-primary" />
            <AlertTitle className="font-bold text-primary">Sign in to Feature Events</AlertTitle>
            <AlertDescription className="text-muted-foreground font-medium">
                Are you an organizer or business owner? Sign in to boost your event&apos;s visibility to the top of the tribe board.
            </AlertDescription>
            <Button asChild size="sm" className="mt-4 font-bold">
                <Link href="/signin?redirect=/events">Sign In</Link>
            </Button>
        </Alert>
      )}

      {isLoading ? (
          <div className="space-y-12">
              <div>
                  <h2 className="text-2xl font-bold mb-6">Featured Events</h2>
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                      <Skeleton className="h-[350px] w-full rounded-xl" />
                      <Skeleton className="h-[350px] w-full rounded-xl" />
                  </div>
              </div>
          </div>
      ) : (
          <div className="space-y-16">
              {/* FEATURED EVENTS SECTION */}
              <section>
                  <div className="flex items-center gap-2 mb-6">
                      <Sparkles className="h-6 w-6 text-primary fill-primary/20" />
                      <h2 className="text-2xl font-black tracking-tight">Featured Events</h2>
                  </div>
                  
                  {featuredEvents.length === 0 ? (
                      <div className="bg-muted border border-dashed border-border/60 rounded-xl p-12 text-center">
                          <Ticket className="h-10 w-10 mx-auto text-muted-foreground/30 mb-3" />
                          <h3 className="font-bold text-lg text-muted-foreground">No featured events</h3>
                          <p className="text-sm text-muted-foreground/70 mt-1 font-medium">Be the first to feature your event and claim the top spot!</p>
                      </div>
                  ) : (
                      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                          {featuredEvents.map(event => (
                              <EventCard key={`featured-${event.id}`} event={event} isFeatured={true} />
                          ))}
                      </div>
                  )}
              </section>

              {/* PUBLIC EVENTS SECTION */}
              <section>
                  <div className="flex items-center gap-2 mb-6 pt-6 border-t border-border/40">
                      <Calendar className="h-6 w-6 text-foreground" />
                      <h2 className="text-2xl font-black tracking-tight">Top Rated Events Near You</h2>
                  </div>
                  
                  {publicEvents.length === 0 ? (
                      <div className="bg-muted border border-dashed border-border/60 rounded-xl p-12 text-center">
                          {loadError ? (
                            <>
                              <p className="text-muted-foreground font-medium">{loadError}</p>
                              <Button
                                variant="outline"
                                size="sm"
                                className="mt-4 font-bold"
                                onClick={() => loadEvents(userCoordinates?.latitude, userCoordinates?.longitude)}
                              >
                                  Retry
                              </Button>
                            </>
                          ) : (
                            <p className="text-muted-foreground font-medium">No upcoming events found near you. Try allowing location access for better results.</p>
                          )}
                      </div>
                  ) : (
                      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                          {publicEvents.map(event => (
                              <EventCard key={`public-${event.id}`} event={event} />
                          ))}
                      </div>
                  )}
              </section>
          </div>
      )}
    </div>
    {guestDialog}
    </>
  );
}

