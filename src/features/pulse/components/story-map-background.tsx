'use client';

import React, { useState, useEffect, useMemo } from 'react';
import { GoogleMap, useJsApiLoader, MarkerF } from '@react-google-maps/api';
import { useTheme } from 'next-themes';
import { useWeather } from '@/shared/providers/weather';
import { useLocation } from '@/shared/hooks/use-location';
import { OsmMapEmbed, isOsmMapMode } from '@/components/map/osm-embed';

const containerStyle = {
  width: '100%',
  height: '100%'
};

// Friendly, neutral-warm dark-gray palette. Avoids heavy purple tinting so the
// map reads as a calm dark canvas rather than a moody one, while keeping a
// small purple accent on POIs to stay on brand.
const darkMapStyles = [
  { elementType: "geometry", stylers: [{ color: "#2c2f36" }] }, // Warm neutral dark gray
  { elementType: "labels.icon", stylers: [{ visibility: "off" }] },
  { elementType: "labels.text.fill", stylers: [{ color: "#b8bdc7" }] }, // Soft light gray
  { elementType: "labels.text.stroke", stylers: [{ color: "#2c2f36" }] },
  { featureType: "administrative", elementType: "geometry", stylers: [{ color: "#a8aeba" }] },
  { featureType: "poi", elementType: "geometry", stylers: [{ color: "#363a42" }] }, // Slightly lighter gray
  { featureType: "poi", elementType: "labels.text.fill", stylers: [{ color: "#c4b5fd" }] }, // Soft purple accent
  { featureType: "poi.park", elementType: "geometry", stylers: [{ color: "#384238" }] }, // Subtle warm green hint for parks
  { featureType: "poi.park", elementType: "labels.text.fill", stylers: [{ color: "#a7d0a3" }] },
  { featureType: "road", elementType: "geometry", stylers: [{ color: "#3d424b" }] },
  { featureType: "road", elementType: "labels.text.fill", stylers: [{ color: "#c0c5cf" }] },
  { featureType: "road", elementType: "geometry.stroke", stylers: [{ color: "#363a42" }] },
  { featureType: "road.highway", elementType: "geometry", stylers: [{ color: "#4a505b" }] },
  { featureType: "transit", elementType: "geometry", stylers: [{ color: "#444a55" }] },
  { featureType: "water", elementType: "geometry", stylers: [{ color: "#1f2a3a" }] }, // Calm deep blue-gray
  { featureType: "water", elementType: "labels.text.fill", stylers: [{ color: "#8fb4d6" }] },
];

// Light mode: warm, airy off-white with soft pastel accents. Reads as
// friendly and inviting without losing the brand's purple character.
const lightMapStyles = [
  { elementType: "geometry", stylers: [{ color: "#fbf9f5" }] }, // Warm off-white
  { elementType: "labels.icon", stylers: [{ visibility: "off" }] },
  { elementType: "labels.text.fill", stylers: [{ color: "#6b6573" }] },
  { elementType: "labels.text.stroke", stylers: [{ color: "#fbf9f5" }] },
  { featureType: "administrative.land_parcel", elementType: "labels.text.fill", stylers: [{ color: "#c4bed1" }] },
  { featureType: "poi", elementType: "geometry", stylers: [{ color: "#f2eee6" }] },
  { featureType: "poi", elementType: "labels.text.fill", stylers: [{ color: "#7c5cd6" }] }, // Brand purple accent
  { featureType: "poi.park", elementType: "geometry", stylers: [{ color: "#e3efd9" }] }, // Soft pastel green
  { featureType: "poi.park", elementType: "labels.text.fill", stylers: [{ color: "#6b9b5e" }] },
  { featureType: "road", elementType: "geometry", stylers: [{ color: "#ffffff" }] },
  { featureType: "road.arterial", elementType: "labels.text.fill", stylers: [{ color: "#8a8195" }] },
  { featureType: "road.highway", elementType: "geometry", stylers: [{ color: "#f0e8db" }] }, // Soft warm cream
  { featureType: "road.highway", elementType: "labels.text.fill", stylers: [{ color: "#6b6573" }] },
  { featureType: "road.local", elementType: "labels.text.fill", stylers: [{ color: "#9c93a6" }] },
  { featureType: "transit.line", elementType: "geometry", stylers: [{ color: "#ede5d5" }] },
  { featureType: "transit.station", elementType: "geometry", stylers: [{ color: "#f2eee6" }] },
  { featureType: "water", elementType: "geometry", stylers: [{ color: "#cfe4f0" }] }, // Soft sky blue
  { featureType: "water", elementType: "labels.text.fill", stylers: [{ color: "#5b8aab" }] }
];

interface StoryMapBackgroundProps {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  items?: any[];
  highlightedItemId?: string | null;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  onItemSelect?: (item: any) => void;
}

export function StoryMapBackground(props: StoryMapBackgroundProps) {
  // With NEXT_PUBLIC_MAP_PROVIDER=osm the decorative backdrop uses a keyless
  // OpenStreetMap embed and never loads the Google Maps script.
  if (isOsmMapMode()) return <StoryMapBackgroundOsm {...props} />;
  return <StoryMapBackgroundInner {...props} />;
}

function StoryMapBackgroundOsm({ items = [] }: StoryMapBackgroundProps) {
  const { location } = useLocation();
  const firstPin = items.find(
    (item) => item?.latitude != null || item?.location?.latitude != null
  );
  const lat = location?.latitude ?? firstPin?.latitude ?? firstPin?.location?.latitude ?? 40.7128;
  const lng = location?.longitude ?? firstPin?.longitude ?? firstPin?.location?.longitude ?? -74.006;

  return (
    <div className="pointer-events-none absolute inset-0 z-0 overflow-hidden opacity-40 mix-blend-luminosity dark:mix-blend-lighten">
      <OsmMapEmbed lat={lat} lng={lng} zoom={12} className="h-full w-full" title="Nearby pulse map" />
      <div className="absolute inset-x-0 bottom-0 h-3/4 bg-gradient-to-t from-muted via-muted/60 to-transparent pointer-events-none" />
      <div className="absolute inset-y-0 left-0 w-1/4 bg-gradient-to-r from-muted/80 to-transparent pointer-events-none" />
      <div className="absolute inset-y-0 right-0 w-1/4 bg-gradient-to-l from-muted/80 to-transparent pointer-events-none" />
      <div className="absolute inset-x-0 top-0 h-1/4 bg-gradient-to-b from-muted/60 to-transparent pointer-events-none" />
    </div>
  );
}

function StoryMapBackgroundInner({
  items = [],
  highlightedItemId,
  onItemSelect,
}: StoryMapBackgroundProps) {
  const { isLoaded } = useJsApiLoader({
    id: 'google-map-script',
    googleMapsApiKey: process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY || ''
  });

  const { resolvedTheme } = useTheme();
  const { timeOfDay } = useWeather();
  const { location: sharedLocation } = useLocation();
  const [userLocation, setUserLocation] = useState<{lat: number, lng: number}>({ lat: 40.7128, lng: -74.0060 }); // Default fallback (NYC)
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (sharedLocation) {
      setUserLocation({
        lat: sharedLocation.latitude,
        lng: sharedLocation.longitude,
      });
    }
  }, [sharedLocation]);

  const isDark = mounted && (resolvedTheme === 'dark' || (resolvedTheme === 'system' && (timeOfDay === 'night' || timeOfDay === 'sunset')));

  // Extract valid lat/lng from pulse items to display on the map
  const displayPins = useMemo(() => {
    const pins = [];
    const colors = ['#8b5cf6', '#3b82f6', '#10b981', '#f59e0b', '#ec4899']; // Purple, Blue, Emerald, Amber, Pink
    
    for (let i = 0; i < items.length; i++) {
        const item = items[i];
        let lat = item.latitude;
        let lng = item.longitude;

        if (lat == null && item.location?.latitude != null) {
            lat = item.location.latitude;
            lng = item.location.longitude;
        }

        if (lat != null && lng != null) {
           pins.push({
              id: item.id || `pin_${i}`,
              lat,
              lng,
              itemData: item,
              color: colors[i % colors.length]
            });
        }
    }
    return pins;
  }, [items]);

  if (!isLoaded || !mounted) {
    return (
      <div className="absolute inset-0 z-0 pointer-events-none bg-muted/20 animate-pulse overflow-hidden" />
    );
  }

  return (
    <div className="pointer-events-none absolute inset-0 z-0 overflow-hidden opacity-50 mix-blend-luminosity dark:mix-blend-lighten [&_.gm-style]:pointer-events-auto">
      <GoogleMap
        mapContainerStyle={containerStyle}
        center={userLocation}
        zoom={12}
        options={{
          styles: isDark ? darkMapStyles : lightMapStyles,
          disableDefaultUI: true,
          zoomControl: false,
          mapTypeControl: false,
          streetViewControl: false,
          fullscreenControl: false,
          draggable: false, // Background is purely decorative
          keyboardShortcuts: false,
        }}
      >
        {displayPins.map((pin) => (
          <MarkerF
            key={pin.id}
            position={{ lat: pin.lat, lng: pin.lng }}
            onClick={() => onItemSelect?.(pin.itemData)}
            icon={{
              path: google.maps.SymbolPath.CIRCLE,
              fillColor: pin.color,
              fillOpacity: 1,
              strokeWeight: highlightedItemId === pin.id ? 4 : 2,
              strokeColor: highlightedItemId === pin.id ? '#fbbf24' : isDark ? '#ffffff' : '#000000',
              scale: highlightedItemId === pin.id ? 9 : 6,
            }}
          />
        ))}
      </GoogleMap>

            {/* Tactical Coordinate Grid Overlay */}
      <div className="absolute inset-0 pointer-events-none mix-blend-overlay opacity-30 dark:opacity-10" style={{
        backgroundImage: 'linear-gradient(rgba(255,255,255,0.5) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.5) 1px, transparent 1px)',
        backgroundSize: '80px 80px',
        backgroundPosition: 'center center'
      }} />
      {/* Gradients to fade out the map at the edges and firmly fade into the muted pulse background at the bottom */}
      <div className="absolute inset-x-0 bottom-0 h-3/4 bg-gradient-to-t from-muted via-muted/60 to-transparent pointer-events-none" />
      <div className="absolute inset-y-0 left-0 w-1/4 bg-gradient-to-r from-muted/80 to-transparent pointer-events-none" />
      <div className="absolute inset-y-0 right-0 w-1/4 bg-gradient-to-l from-muted/80 to-transparent pointer-events-none" />
      <div className="absolute inset-x-0 top-0 h-1/4 bg-gradient-to-b from-muted/60 to-transparent pointer-events-none" />
    </div>
  );
}

