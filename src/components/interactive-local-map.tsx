'use client';

import { useState, useEffect, useCallback, useMemo } from 'react';
import { GoogleMap, useJsApiLoader, InfoWindow, OverlayViewF } from '@react-google-maps/api';
import { useTheme } from 'next-themes';
import { useWeather } from '@/shared/providers/weather';
import { getActiveAdCampaignsAction } from '@/app/actions/commerce';
import { Button } from '@/components/ui/button';
import { PostCard } from '@/features/pulse/components/post-card';
import { RecommendationCard } from '@/features/pulse/components/recommendation-card';
import { PublicPlanCard } from '@/features/pulse/components/public-plan-card';
import { AdCampaignCard } from '@/features/pulse/components/ad-campaign-card';
import type { TribeEvent } from '@/lib/types';
import type { AdCampaign } from '@/services/server/commerce/ads';
import { Calendar, Loader2, Megaphone, MessageSquare, Map as MapIcon, Radio, Sparkles, Star, ChevronUp, ChevronDown } from 'lucide-react';
import { IdentityMapPin } from '@/components/local-map/identity-map-pin';
import { collection, onSnapshot } from 'firebase/firestore';
import { useFirestore } from '@/shared/providers/firebase';
import { getLiveVibeZones, type VibeZone } from '@/services/babel-forge-vibe';
import { Activity } from 'lucide-react';
import { OsmMapEmbed, isOsmMapMode } from '@/components/map/osm-embed';

const containerStyle = {
  width: '100%',
  height: '100%'
};

// Premium dark mode style for the map
const darkMapStyles = [
  { elementType: "geometry", stylers: [{ color: "#1e1b24" }] }, // Dark gray with purple hint
  { elementType: "labels.icon", stylers: [{ visibility: "off" }] },
  { elementType: "labels.text.fill", stylers: [{ color: "#8b7e9a" }] },
  { elementType: "labels.text.stroke", stylers: [{ color: "#1e1b24" }] },
  { featureType: "administrative", elementType: "geometry", stylers: [{ color: "#8b7e9a" }] },
  { featureType: "poi", elementType: "geometry", stylers: [{ color: "#25212d" }] }, // Slightly lighter purple-gray
  { featureType: "poi", elementType: "labels.text.fill", stylers: [{ color: "#a78bfa" }] }, // Purple accent
  { featureType: "road", elementType: "geometry", stylers: [{ color: "#2a2631" }] },
  { featureType: "road", elementType: "labels.text.fill", stylers: [{ color: "#a098b0" }] },
  { featureType: "road", elementType: "geometry.stroke", stylers: [{ color: "#25212d" }] },
  { featureType: "transit", elementType: "geometry", stylers: [{ color: "#362f44" }] },
  { featureType: "water", elementType: "geometry", stylers: [{ color: "#16131c" }] },
  { featureType: "water", elementType: "labels.text.fill", stylers: [{ color: "#6a5c80" }] },
];

const lightMapStyles = [
  { elementType: "geometry", stylers: [{ color: "#f8f7fa" }] }, // Light gray with purple hint
  { elementType: "labels.icon", stylers: [{ visibility: "off" }] },
  { elementType: "labels.text.fill", stylers: [{ color: "#8b7e9a" }] },
  { elementType: "labels.text.stroke", stylers: [{ color: "#f8f7fa" }] },
  { featureType: "administrative.land_parcel", elementType: "labels.text.fill", stylers: [{ color: "#d2cbe0" }] },
  { featureType: "poi", elementType: "geometry", stylers: [{ color: "#f0edf5" }] },
  { featureType: "poi", elementType: "labels.text.fill", stylers: [{ color: "#8b5cf6" }] }, // Purple accent
  { featureType: "poi.park", elementType: "geometry", stylers: [{ color: "#e8e4f0" }] },
  { featureType: "poi.park", elementType: "labels.text.fill", stylers: [{ color: "#a78bfa" }] },
  { featureType: "road", elementType: "geometry", stylers: [{ color: "#ffffff" }] },
  { featureType: "road.arterial", elementType: "labels.text.fill", stylers: [{ color: "#9c8eb0" }] },
  { featureType: "road.highway", elementType: "geometry", stylers: [{ color: "#e8e4f0" }] },
  { featureType: "road.highway", elementType: "labels.text.fill", stylers: [{ color: "#8b7e9a" }] },
  { featureType: "road.local", elementType: "labels.text.fill", stylers: [{ color: "#b5a8c9" }] },
  { featureType: "transit.line", elementType: "geometry", stylers: [{ color: "#e8e4f0" }] },
  { featureType: "transit.station", elementType: "geometry", stylers: [{ color: "#f0edf5" }] },
  { featureType: "water", elementType: "geometry", stylers: [{ color: "#e0d8ea" }] },
  { featureType: "water", elementType: "labels.text.fill", stylers: [{ color: "#a78bfa" }] }
];

function getMarkerPulseClassName(isHighlighted: boolean, isGeneralPost: boolean) {
  if (isHighlighted) return 'border-amber-300 bg-amber-300/20';
  if (isGeneralPost) return 'border-primary/40 bg-primary/15';
  return 'border-emerald-300/40 bg-emerald-300/15';
}

interface LocalitySummary {
  events: TribeEvent[];
  deals: AdCampaign[];
  highlightedEvent?: TribeEvent;
  highlightedDeal?: AdCampaign;
  nearbyPostCount: number;
  nearbyEventCount: number;
  nearbyDealCount: number;
}

function InteractiveLocalMapInner({ 
    items, 
    userLocation,
    highlightedItemId,
}: { 
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    items: any[], 
    userLocation: {lat: number, lng: number},
    highlightedItemId?: string | null,
}) {
  const { resolvedTheme } = useTheme();
  const { timeOfDay } = useWeather();
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  const isDark = mounted && (resolvedTheme === 'dark' || (resolvedTheme === 'system' && (timeOfDay === 'night' || timeOfDay === 'sunset')));

  const { isLoaded } = useJsApiLoader({
    id: 'google-map-script',
    googleMapsApiKey: process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY || ''
  });

  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const [map, setMap] = useState<google.maps.Map | null>(null);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const [selectedItem, setSelectedItem] = useState<any | null>(null);
  const [isPulseEnabled, setIsPulseEnabled] = useState(false);
  const [isPulseExpanded, setIsPulseExpanded] = useState(true);
  const [isPulseLoading, setIsPulseLoading] = useState(false);
  const [pulseLoadError, setPulseLoadError] = useState<string | null>(null);
  const [pulseSummary, setPulseSummary] = useState<LocalitySummary | null>(null);
  const [liveEvents, setLiveEvents] = useState<TribeEvent[]>([]);
  const db = useFirestore();

  const [isVibeMapEnabled, setIsVibeMapEnabled] = useState(false);
  const [isVibeLoading, setIsVibeLoading] = useState(false);
  const [vibeZones, setVibeZones] = useState<VibeZone[]>([]);

  useEffect(() => {
    if (!db) return;
    // Listen to events collection in real-time
    const unsubscribe = onSnapshot(collection(db, 'events'), (snapshot) => {
      const eventsData = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as TribeEvent));
      setLiveEvents(eventsData);
      
      // Update pulse summary automatically if pulse is enabled
      setPulseSummary(prev => {
        if (!prev) return prev;
        return {
          ...prev,
          events: eventsData,
          highlightedEvent: eventsData.find((event) => event.isFeatured) || eventsData[0],
          nearbyEventCount: eventsData.length,
        };
      });
    }, (error) => {
      console.error('Error fetching events:', error);
    });
    return () => unsubscribe();
  }, [db]);

  const onLoad = useCallback(function callback(map: google.maps.Map) {
    setMap(map);
  }, []);

  const onUnmount = useCallback(function callback() {
    setMap(null);
  }, []);

  const loadPulseSummary = useCallback(async () => {
    setIsPulseLoading(true);
    setPulseLoadError(null);

    try {
      // Fetch only deals via Server Action; events come from onSnapshot
      const dealsResult = await getActiveAdCampaignsAction(userLocation.lat, userLocation.lng);

      const nearbyEvents = liveEvents;
      const nearbyDeals = dealsResult.success ? (dealsResult.campaigns ?? []) as AdCampaign[] : [];

      setPulseSummary({
        events: nearbyEvents,
        deals: nearbyDeals,
        highlightedEvent: nearbyEvents.find((event) => event.isFeatured) || nearbyEvents[0],
        highlightedDeal: nearbyDeals[0],
        nearbyPostCount: items.filter((item) => {
          const lat = item.latitude ?? item.location?.latitude;
          const lng = item.longitude ?? item.location?.longitude;
          const isStandardPost = !item.type || item.type === 'post';
          return isStandardPost && item.showOnMap && lat != null && lng != null;
        }).length,
        nearbyEventCount: nearbyEvents.length,
        nearbyDealCount: nearbyDeals.length,
      });
    } catch (error: unknown) {
      setPulseSummary(null);
      setPulseLoadError(error instanceof Error ? error.message : 'Unable to scan the pulse right now.');
    } finally {
      setIsPulseLoading(false);
    }
  }, [userLocation.lat, userLocation.lng, items, liveEvents]);

  const handleTogglePulse = useCallback(async () => {
    if (isPulseEnabled) {
      setIsPulseEnabled(false);
      return;
    }

    setIsPulseEnabled(true);

    if (!isPulseLoading) {
      await loadPulseSummary();
    }
  }, [isPulseEnabled, isPulseLoading, loadPulseSummary]);

  const handleToggleVibeMap = useCallback(async () => {
    if (isVibeMapEnabled) {
      setIsVibeMapEnabled(false);
      return;
    }

    setIsVibeMapEnabled(true);
    if (vibeZones.length === 0 && !isVibeLoading) {
      setIsVibeLoading(true);
      try {
        const zones = await getLiveVibeZones(userLocation.lat, userLocation.lng);
        setVibeZones(zones);
      } catch (err) {
        console.error('Failed to load vibe zones', err);
      } finally {
        setIsVibeLoading(false);
      }
    }
  }, [isVibeMapEnabled, vibeZones.length, isVibeLoading, userLocation.lat, userLocation.lng]);

  const markers = useMemo(() => {
    return items
      .map(item => {
        let lat = item.latitude;
        let lng = item.longitude;
        
        // If nested location object exists
        if (lat == null && item.location?.latitude != null) {
            lat = item.location.latitude;
            lng = item.location.longitude;
        }

        if (lat == null || lng == null) return null;

        return {
          ...item,
          lat,
          lng
        };
      })
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      .filter((marker: any) => {
        if (!marker) return false;
        // Don't show regular posts on map for privacy unless explicitly opted in
        const isStandardPost = !marker.type || marker.type === 'post';
        const shouldShowPost = !isStandardPost || marker.showOnMap || marker.id === highlightedItemId;
        if (!shouldShowPost) return false;
        return true;
      });
  }, [items, highlightedItemId]);

  // Generate map markers for pulse radar items (events + deals)
  const pulseMarkers = useMemo(() => {
    if (!isPulseEnabled || !pulseSummary) return [];

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const result: any[] = [];

    // Events — use pre-calculated geocoded coordinates, scatter as fallback
    pulseSummary.events.forEach((event, i) => {
      let lat: number;
      let lng: number;

      // Type cast locally to access lat/lng since TribeEvent might not explicitly have them yet
      const e = event as TribeEvent & { lat?: number; lng?: number };

      if (e.lat != null && e.lng != null) {
        // Real geocoded location from Firestore
        lat = e.lat;
        lng = e.lng;
      } else {
        // Fallback: scatter in a ring around user
        const angle = (2 * Math.PI * i) / Math.max(pulseSummary.events.length, 1);
        lat = userLocation.lat + Math.cos(angle) * 0.008 * (1 + i * 0.15);
        lng = userLocation.lng + Math.sin(angle) * 0.008 * (1 + i * 0.15);
      }

      result.push({
        type: 'pulse_event',
        id: `pulse_event_${event.id}`,
        lat,
        lng,
        title: event.title,
        venue: event.venue,
        date: event.date,
        category: event.category,
        description: event.description,
        externalUrl: event.externalUrl,
        imageUrl: event.imageUrl,
      });
    });

    // Deals — AdCampaigns have lat/lng
    pulseSummary.deals.forEach((deal, i) => {
      if (deal.latitude != null && deal.longitude != null) {
        result.push({
          type: 'pulse_deal',
          id: `pulse_deal_${deal.id}`,
          lat: deal.latitude,
          lng: deal.longitude,
          content: deal.content,
          businessId: deal.businessId,
          tier: deal.tier,
        });
      } else {
        // Fallback: scatter near user
        const angle = (2 * Math.PI * (i + pulseSummary.events.length)) / Math.max(pulseSummary.deals.length + pulseSummary.events.length, 1);
        result.push({
          type: 'pulse_deal',
          id: `pulse_deal_${deal.id}`,
          lat: userLocation.lat + Math.cos(angle) * 0.006,
          lng: userLocation.lng + Math.sin(angle) * 0.006,
          content: deal.content,
          businessId: deal.businessId,
          tier: deal.tier,
        });
      }
    });

    return result;
  }, [isPulseEnabled, pulseSummary, userLocation.lat, userLocation.lng]);

  const allMarkers = useMemo(() => {
    return [...markers, ...pulseMarkers];
  }, [markers, pulseMarkers]);

  useEffect(() => {
    if (!highlightedItemId) return;
    const highlightedMarker = allMarkers.find((marker) => marker.id === highlightedItemId);
    if (!highlightedMarker) return;
    setSelectedItem(highlightedMarker);
    map?.panTo({ lat: highlightedMarker.lat, lng: highlightedMarker.lng });
  }, [allMarkers, highlightedItemId, map]);

  if (!isLoaded) {
    return (
        <div className="w-full h-[600px] md:h-[700px] bg-muted animate-pulse rounded-3xl flex items-center justify-center border border-border/40 shadow-sm">
            <span className="text-muted-foreground font-medium flex items-center gap-2">
                <div className="w-4 h-4 border-2 border-primary border-t-transparent rounded-full animate-spin" />
                Loading Map...
            </span>
        </div>
    );
  }

  return (
    <div className="w-[calc(100%+2rem)] md:w-[calc(100%+3rem)] -mx-4 md:-mx-6 h-[600px] md:h-[700px] relative overflow-hidden">
            {/* Tactical Coordinate Grid Overlay */}
      <div className="absolute inset-0 pointer-events-none mix-blend-overlay opacity-30 dark:opacity-10" style={{
        backgroundImage: 'linear-gradient(rgba(255,255,255,0.5) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.5) 1px, transparent 1px)',
        backgroundSize: '80px 80px',
        backgroundPosition: 'center center'
      }} />
      {/* Downward bleed gradient over the map */}
      <div className="absolute inset-0 pointer-events-none z-10 bg-gradient-to-b from-transparent via-background/20 to-background" />
      <GoogleMap
        mapContainerStyle={containerStyle}
        center={userLocation}
        zoom={13}
        onLoad={onLoad}
        onUnmount={onUnmount}
        options={{
          styles: isDark ? darkMapStyles : lightMapStyles,
          disableDefaultUI: true,
          zoomControl: true,
          mapTypeControl: false,
          streetViewControl: false,
          fullscreenControl: true,
        }}
        onClick={() => setSelectedItem(null)}
      >
        {/* eslint-disable-next-line @typescript-eslint/no-explicit-any */}
        {allMarkers.map((marker: any, i: number) => {
          const isHighlighted = highlightedItemId === marker.id;
          const isGeneralPost = marker.locationPrecision === 'general';
          const isPulseEnabledPost = isPulseEnabled && (!marker.type || marker.type === 'post');
          const shouldPulseMarker = isHighlighted || isGeneralPost || isPulseEnabledPost;
          const pulseClassName = getMarkerPulseClassName(isHighlighted, isGeneralPost);
          return (
            <OverlayViewF
                key={`${marker.type}-${marker.id || i}`}
                position={{ lat: marker.lat, lng: marker.lng }}
                mapPaneName="overlayMouseTarget"
            >
                <div
                    onClick={(e) => { e.stopPropagation(); setSelectedItem(marker); }}
                    className={`transform -translate-x-1/2 -translate-y-full cursor-pointer transition-transform origin-bottom ${isHighlighted ? 'scale-125 drop-shadow-[0_0_18px_rgba(251,191,36,0.9)]' : 'hover:scale-110'}`}
                >
                  {shouldPulseMarker && (
                    <span className={`absolute left-1/2 top-1/2 -z-10 h-16 w-16 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 animate-ping ${pulseClassName}`} />
                  )}
                  <IdentityMapPin marker={marker} />
                </div>
            </OverlayViewF>
          );
        })}

        {selectedItem && (
          <InfoWindow
            position={{ lat: selectedItem.lat, lng: selectedItem.lng }}
            onCloseClick={() => setSelectedItem(null)}
          >
            <div className="w-[300px] max-w-[85vw] p-0 -m-2 bg-background rounded-2xl shadow-xl overflow-hidden">
               {/* We render a slightly simplified version of the cards to fit nicely inside the InfoWindow */}
               <div className="max-h-[400px] overflow-y-auto no-scrollbar pointer-events-auto">
                    {selectedItem.type === 'post' && (
                        <PostCard 
                            post={selectedItem} 
                            onVote={() => {}} 
                            onRepost={() => {}} 
                            onFollow={() => {}} 
                        />
                    )}
                    {selectedItem.type === 'plan' && <PublicPlanCard plan={selectedItem} />}
                    {selectedItem.type === 'recommendation' && <RecommendationCard recommendation={selectedItem} />}
                    {selectedItem.type === 'ad_campaign' && <AdCampaignCard campaign={selectedItem.campaign} />}
                    {selectedItem.type === 'pulse_event' && (
                      <div className="p-4 space-y-2">
                        <div className="flex items-center gap-2">
                          <Calendar className="h-4 w-4 text-orange-500" />
                          <span className="text-[10px] font-bold uppercase tracking-widest text-orange-600">Nearby Event</span>
                        </div>
                        <h3 className="font-black text-base tracking-tight">{selectedItem.title}</h3>
                        <p className="text-xs text-muted-foreground">{selectedItem.venue} · {selectedItem.date}</p>
                        {selectedItem.description && <p className="text-sm text-foreground/80 line-clamp-3">{selectedItem.description}</p>}
                        {selectedItem.externalUrl && (
                          <a href={selectedItem.externalUrl} target="_blank" rel="noopener noreferrer" className="text-xs text-primary font-bold hover:underline inline-flex items-center gap-1">View Details →</a>
                        )}
                      </div>
                    )}
                    {selectedItem.type === 'pulse_deal' && (
                      <div className="p-4 space-y-2">
                        <div className="flex items-center gap-2">
                          <Sparkles className="h-4 w-4 text-pink-500" />
                          <span className="text-[10px] font-bold uppercase tracking-widest text-pink-600">Local Offer</span>
                        </div>
                        <p className="text-sm font-medium text-foreground">{selectedItem.content}</p>
                        <span className="inline-block text-[10px] bg-pink-500/10 text-pink-600 font-bold px-2 py-0.5 rounded-full">{selectedItem.tier} tier</span>
                      </div>
                    )}
               </div>
            </div>
          </InfoWindow>
        )}

        {isPulseEnabled && (
          <OverlayViewF position={userLocation} mapPaneName="overlayLayer">
            <div className="pointer-events-none relative h-40 w-40 -translate-x-1/2 -translate-y-1/2">
              {[0, 800, 1600].map((delayMs) => (
                <span
                  key={delayMs}
                  className="absolute inset-0 rounded-full border border-emerald-400/25 bg-emerald-400/5 animate-ping"
                  style={{ animationDelay: `${delayMs}ms`, animationDuration: '2400ms' }}
                />
              ))}
              <span className="absolute inset-3 rounded-full border border-emerald-300/15" />
              <span className="absolute inset-8 rounded-full border border-emerald-300/10" />
              <span
                className="absolute left-1/2 top-1/2 h-[2px] w-16 -translate-y-1/2 origin-left bg-gradient-to-r from-emerald-300/90 to-transparent"
                style={{ animation: 'spin 4s linear infinite' }}
              />
              <span className="absolute left-1/2 top-1/2 h-4 w-4 -translate-x-1/2 -translate-y-1/2 rounded-full bg-emerald-400 shadow-[0_0_20px_rgba(52,211,153,0.75)]" />
            </div>
          </OverlayViewF>
        )}

        {isVibeMapEnabled && vibeZones.map((zone) => {
          let colorClass = 'from-emerald-400 to-teal-400';
          let textColorClass = 'text-emerald-700 dark:text-emerald-300';
          let borderColorClass = 'border-emerald-500/20';
          let bgColorClass = 'bg-emerald-500/10';

          if (zone.energyLevel > 70) { 
            colorClass = 'from-orange-400 to-amber-500'; 
            textColorClass = 'text-orange-700 dark:text-orange-300';
            borderColorClass = 'border-orange-500/20';
            bgColorClass = 'bg-orange-500/10';
          }
          else if (zone.energyLevel < 40) { 
            colorClass = 'from-blue-400 to-indigo-500'; 
            textColorClass = 'text-blue-700 dark:text-blue-300';
            borderColorClass = 'border-blue-500/20';
            bgColorClass = 'bg-blue-500/10';
          }

          return (
            <OverlayViewF key={zone.id} position={{ lat: zone.latitude, lng: zone.longitude }} mapPaneName="overlayLayer">
              <div className="pointer-events-none relative flex flex-col items-center justify-center -translate-x-1/2 -translate-y-1/2">
                <span className={`absolute rounded-full opacity-20 blur-2xl animate-pulse bg-gradient-to-tr ${colorClass}`} style={{ width: '250px', height: '250px', animationDuration: '4s' }} />
                <span className={`absolute rounded-full opacity-40 blur-xl animate-pulse bg-gradient-to-tr ${colorClass}`} style={{ width: '150px', height: '150px', animationDelay: '1s', animationDuration: '3s' }} />
                <div className={`relative z-10 ${bgColorClass} backdrop-blur-md px-3 py-1.5 rounded-full border ${borderColorClass} shadow-xl flex items-center gap-1.5`}>
                  <Activity className={`w-3.5 h-3.5 ${textColorClass}`} />
                  <span className={`text-[9px] font-black uppercase tracking-widest ${textColorClass} drop-shadow-sm`}>{zone.vibe}</span>
                </div>
              </div>
            </OverlayViewF>
          );
        })}
      </GoogleMap>

      <div className="absolute left-7 right-7 top-4 z-20 sm:left-auto sm:right-8 sm:top-6 flex flex-col sm:flex-row gap-2">
        <Button
          type="button"
          variant={isPulseEnabled ? 'default' : 'outline'}
          size="sm"
          className="w-full justify-center rounded-full border-border/50 bg-background/90 px-4 font-bold shadow-lg backdrop-blur-md sm:w-auto sm:justify-start"
          onClick={() => void handleTogglePulse()}
          disabled={isPulseLoading}
        >
          {isPulseLoading ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Radio className="mr-2 h-4 w-4" />}
          {isPulseEnabled ? 'Hide Pulse Radar' : 'Show Pulse Radar'}
        </Button>
        <Button
          type="button"
          variant={isVibeMapEnabled ? 'default' : 'outline'}
          size="sm"
          className="w-full justify-center rounded-full border-border/50 bg-background/90 px-4 font-bold shadow-lg backdrop-blur-md sm:w-auto sm:justify-start"
          onClick={() => void handleToggleVibeMap()}
          disabled={isVibeLoading}
        >
          {isVibeLoading ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Activity className="mr-2 h-4 w-4" />}
          {isVibeMapEnabled ? 'Hide Vibe Map' : 'Show Vibe Map'}
        </Button>
      </div>

      {isPulseEnabled && (
        <div className="absolute left-7 right-7 top-[7.5rem] z-20 max-h-[calc(100%-11rem)] w-auto rounded-[1.5rem] border border-border/50 bg-background/90 p-4 shadow-xl backdrop-blur-md sm:left-8 sm:right-auto sm:top-[4.5rem] sm:max-h-[calc(100%-8rem)] sm:w-[22rem] flex flex-col">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.24em] text-muted-foreground cursor-pointer" onClick={() => setIsPulseExpanded(!isPulseExpanded)}>
              <span className="h-2.5 w-2.5 rounded-full bg-emerald-500 animate-pulse" />
              <Radio className="h-3.5 w-3.5 text-emerald-500" />
              Pulse Radar
            </div>
            <Button variant="ghost" size="icon" className="h-6 w-6 rounded-full" onClick={() => setIsPulseExpanded(!isPulseExpanded)}>
              {isPulseExpanded ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
            </Button>
          </div>

          {isPulseExpanded && (
            <div className="mt-4 overflow-y-auto pr-1 -mr-1 no-scrollbar">
              {isPulseLoading ? (
                <div className="flex items-center gap-3 rounded-2xl border border-border/40 bg-muted/40 px-4 py-3 text-sm text-muted-foreground">
                  <Loader2 className="h-4 w-4 animate-spin text-primary" />
                  Scanning for nearby posts, events, and offers...
                </div>
              ) : pulseLoadError ? (
                <div className="rounded-2xl border border-destructive/20 bg-destructive/5 px-4 py-3 text-sm text-destructive">
                  {pulseLoadError}
                </div>
              ) : (
                <div className="space-y-3 pb-2">
                  <div className="grid grid-cols-3 gap-3 text-sm">
                    <div className="rounded-2xl border border-border/40 bg-muted/30 px-4 py-3">
                      <div className="flex items-center gap-2 text-muted-foreground">
                        <MessageSquare className="h-4 w-4 text-primary" />
                        Posts
                      </div>
                      <div className="mt-2 text-2xl font-black tracking-tight text-foreground">
                        {pulseSummary?.nearbyPostCount ?? 0}
                      </div>
                    </div>
                    <div className="rounded-2xl border border-border/40 bg-muted/30 px-4 py-3">
                      <div className="flex items-center gap-2 text-muted-foreground">
                        <Calendar className="h-4 w-4 text-primary" />
                        Events
                      </div>
                      <div className="mt-2 text-2xl font-black tracking-tight text-foreground">
                        {pulseSummary?.nearbyEventCount ?? 0}
                      </div>
                    </div>
                    <div className="rounded-2xl border border-border/40 bg-muted/30 px-4 py-3">
                      <div className="flex items-center gap-2 text-muted-foreground">
                        <Megaphone className="h-4 w-4 text-amber-500" />
                        Offers
                      </div>
                      <div className="mt-2 text-2xl font-black tracking-tight text-foreground">
                        {pulseSummary?.nearbyDealCount ?? 0}
                      </div>
                    </div>
                  </div>

                  {pulseSummary?.highlightedEvent ? (
                    <div className="rounded-2xl border border-emerald-500/20 bg-emerald-500/[0.08] px-4 py-3">
                      <div className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.24em] text-emerald-600">
                        <Sparkles className="h-3.5 w-3.5" />
                        Strongest event signal
                      </div>
                      <div className="mt-2 font-black tracking-tight text-foreground">{pulseSummary.highlightedEvent.title}</div>
                      <div className="mt-1 text-sm text-muted-foreground">{pulseSummary.highlightedEvent.venue} · {pulseSummary.highlightedEvent.date}</div>
                    </div>
                  ) : null}

                  {pulseSummary?.highlightedDeal ? (
                    <div className="rounded-2xl border border-amber-500/20 bg-amber-500/[0.08] px-4 py-3">
                      <div className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.24em] text-amber-600">
                        <Megaphone className="h-3.5 w-3.5" />
                        Fresh local offer
                      </div>
                      <div className="mt-2 text-sm font-medium text-foreground">{pulseSummary.highlightedDeal.content}</div>
                    </div>
                  ) : null}

                  {!pulseSummary?.highlightedEvent && !pulseSummary?.highlightedDeal ? (
                    <div className="rounded-2xl border border-border/40 bg-muted/30 px-4 py-3 text-sm text-muted-foreground">
                      No strong live pulse is surfacing right here yet. Keep the radar on while exploring the map.
                    </div>
                  ) : null}
                </div>
              )}
            </div>
          )}
        </div>
      )}
      
      {/* Legend overlay */}
        <div className="absolute bottom-8 left-7 right-7 z-20 rounded-2xl border border-border/50 bg-background/90 p-3 text-xs font-medium shadow-xl backdrop-blur-md sm:bottom-8 sm:left-8 sm:right-auto sm:w-[18rem]">
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-1 sm:gap-2.5">
          <div className="flex min-w-0 items-center gap-2">
              <div className="bg-primary text-primary-foreground p-1 rounded-md border border-primary-foreground/20">
                 <MessageSquare className="w-3 h-3" />
              </div>
            <span className="truncate">Public Posts</span>
          </div>
          <div className="flex min-w-0 items-center gap-2">
              <div className="bg-blue-500 text-white p-1 rounded-md border border-white/20">
                 <MapIcon className="w-3 h-3" />
              </div>
            <span className="truncate">Active Plans</span>
          </div>
          <div className="flex min-w-0 items-center gap-2">
              <div className="bg-emerald-500 text-white p-1 rounded-md border border-white/20">
                 <Star className="w-3 h-3" />
              </div>
            <span className="truncate">Recommendations</span>
          </div>
          <div className="flex min-w-0 items-center gap-2">
              <div className="bg-amber-500 text-white p-1 rounded-md border border-white/20">
                 <Megaphone className="w-3 h-3" />
              </div>
            <span className="truncate">Sponsored</span>
          </div>
          {isPulseEnabled && (
            <>
              <div className="flex min-w-0 items-center gap-2">
                  <div className="bg-orange-500 text-white p-1 rounded-md border border-white/20">
                     <Calendar className="w-3 h-3" />
                  </div>
                <span className="truncate">Nearby Events</span>
              </div>
              <div className="flex min-w-0 items-center gap-2">
                  <div className="bg-pink-500 text-white p-1 rounded-md border border-white/20">
                     <Sparkles className="w-3 h-3" />
                  </div>
                <span className="truncate">Local Offers</span>
              </div>
            </>
          )}
          </div>
      </div>
    </div>
  );
}


/**
 * Map entry point.
 *
 * With NEXT_PUBLIC_MAP_PROVIDER=osm we render the key-less OpenStreetMap embed
 * so the app is usable without a Google Maps key. Otherwise the full Google
 * view (markers, cards, ads) is used.
 */
export function InteractiveLocalMap(props: {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  items: any[];
  userLocation: { lat: number; lng: number };
  highlightedItemId?: string | null;
}) {
  if (isOsmMapMode()) {
    return (
      <div className="relative h-full w-full overflow-hidden rounded-xl border border-border/40">
        <OsmMapEmbed
          lat={props.userLocation.lat}
          lng={props.userLocation.lng}
          title="Local map (OpenStreetMap)"
        />
        <div className="pointer-events-none absolute bottom-2 left-2 rounded-md bg-background/80 px-2 py-1 text-[10px] text-muted-foreground backdrop-blur">
          OpenStreetMap · demo mode
        </div>
      </div>
    );
  }
  return <InteractiveLocalMapInner {...props} />;
}
