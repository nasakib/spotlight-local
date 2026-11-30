'use client';

import { useEffect, useRef } from 'react';
import { usePathname } from 'next/navigation';

import { useUser } from '@/shared/providers/firebase/provider';
import { handleGeofenceTransition } from '@/services/server/proximity';
import { useToast } from '@/shared/hooks/use-toast';
import { getPublicEventsAction } from '@/app/events/actions';
import { getActiveAdCampaignsAction } from '@/app/actions/commerce';
import { useLocation } from '@/shared/hooks/use-location';
import type { TribeEvent } from '@/lib/types';

export function ProximityEngine() {
  const { user } = useUser();
  const { toast } = useToast();
  const pathname = usePathname();
  const lastPulseRef = useRef<string | null>(null);

  const enablePulse = !!user && !user.isAnonymous && !['/', '/signin', '/signup'].includes(pathname || '');
  const { location } = useLocation({
    enabled: enablePulse,
    precision: 'approximate',
    geofenceRadiusMeters: 1609,
  });

  useEffect(() => {
    if (!user || user.isAnonymous || !location) {
      return;
    }

    let isCancelled = false;

    const updatePulse = async () => {
      await handleGeofenceTransition(location.latitude, location.longitude, user.uid);

      const [eventsResult, dealsResult] = await Promise.all([
        getPublicEventsAction(location.latitude, location.longitude),
        getActiveAdCampaignsAction(location.latitude, location.longitude),
      ]);

      if (isCancelled) {
        return;
      }

      const nearbyEvents = (eventsResult.events ?? []) as TribeEvent[];
      const highlightedEvent = nearbyEvents.find((event) => event.isFeatured) || nearbyEvents[0];
      const highlightedDeal = dealsResult.success ? dealsResult.campaigns?.[0] : undefined;

      if (!highlightedEvent && !highlightedDeal) {
        return;
      }

      const pulseKey = [location.geohash, highlightedEvent?.id, highlightedDeal?.id].filter(Boolean).join('|');
      if (lastPulseRef.current === pulseKey) {
        return;
      }

      lastPulseRef.current = pulseKey;

      if (highlightedEvent && highlightedDeal) {
        toast({
          title: 'Local Pulse',
          description: `${highlightedEvent.title} is bubbling nearby, and there’s a fresh local deal waiting too.`,
        });
        return;
      }

      if (highlightedEvent) {
        toast({
          title: 'Local Pulse',
          description: `${highlightedEvent.title} looks active near you right now.`,
        });
        return;
      }

      if (highlightedDeal) {
        toast({
          title: 'Local Pulse',
          description: `A nearby promotion just surfaced: ${highlightedDeal.content}`,
        });
      }
    };

    void updatePulse();

    return () => {
      isCancelled = true;
    };
  }, [location, toast, user]);

  return null; // This component has no UI
}

