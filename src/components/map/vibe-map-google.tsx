'use client';

import { GoogleMap, OverlayViewF, useJsApiLoader } from '@react-google-maps/api';
import { Activity } from 'lucide-react';
import { cn } from '@/shared/utils';
import type { VibeZone } from '@/services/babel-forge-vibe';

/**
 * Google-powered vibe map. Kept in its own module so the OpenStreetMap build
 * never imports the Google Maps loader (and therefore never requests the
 * Google script).
 */
export function VibeMapGoogle({
  center,
  zones,
  onSelect,
}: {
  center: { lat: number; lng: number };
  zones: VibeZone[];
  onSelect: (vibe: string) => void;
}) {
  const { isLoaded } = useJsApiLoader({
    id: 'google-map-script',
    googleMapsApiKey: process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY || '',
  });

  if (!isLoaded) {
    return <div className="h-full w-full animate-pulse bg-muted/20" />;
  }

  return (
    <GoogleMap
      mapContainerStyle={{ width: '100%', height: '100%' }}
      center={center}
      zoom={13}
      options={{ disableDefaultUI: true, clickableIcons: false, mapId: 'f00e9fcb9bbdf209' }}
    >
      {zones.map((zone) => {
        const hot = zone.energyLevel > 70;
        const calm = zone.energyLevel < 40;
        const gradientClass = hot
          ? 'from-orange-400 via-orange-400/50 to-transparent'
          : calm
            ? 'from-blue-400 via-blue-400/50 to-transparent'
            : 'from-emerald-400 via-emerald-400/50 to-transparent';
        const textColorClass = hot
          ? 'text-orange-700 dark:text-orange-300'
          : calm
            ? 'text-blue-700 dark:text-blue-300'
            : 'text-emerald-700 dark:text-emerald-300';
        const borderColorClass = hot
          ? 'border-orange-500/20'
          : calm
            ? 'border-blue-500/20'
            : 'border-emerald-500/20';
        const bgColorClass = hot
          ? 'bg-orange-500/10'
          : calm
            ? 'bg-blue-500/10'
            : 'bg-emerald-500/10';

        return (
          <OverlayViewF
            key={zone.id}
            position={{ lat: zone.latitude, lng: zone.longitude }}
            mapPaneName="overlayMouseTarget"
          >
            <div
              className="relative flex flex-col items-center justify-center -translate-x-1/2 -translate-y-1/2 cursor-pointer group"
              onClick={() => onSelect(zone.vibe)}
            >
              <span
                className={cn(
                  'absolute rounded-full opacity-30 animate-pulse pointer-events-none transition-opacity bg-[radial-gradient(circle,_var(--tw-gradient-stops))]',
                  gradientClass
                )}
                style={{ width: '160px', height: '160px', animationDuration: '4s' }}
              />
              <span
                className={cn(
                  'absolute rounded-full opacity-50 animate-pulse pointer-events-none bg-[radial-gradient(circle,_var(--tw-gradient-stops))]',
                  gradientClass
                )}
                style={{ width: '100px', height: '100px', animationDelay: '1s', animationDuration: '3s' }}
              />
              <div
                className={cn(
                  'relative z-10 backdrop-blur-sm px-3 py-1.5 rounded-full border shadow-xl flex items-center gap-1.5 group-hover:scale-110 transition-transform',
                  bgColorClass,
                  borderColorClass
                )}
              >
                <Activity className={cn('w-3.5 h-3.5', textColorClass)} />
                <span
                  className={cn(
                    'text-[10px] font-black uppercase tracking-widest drop-shadow-sm',
                    textColorClass
                  )}
                >
                  {zone.vibe}
                </span>
              </div>
            </div>
          </OverlayViewF>
        );
      })}
    </GoogleMap>
  );
}
