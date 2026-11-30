
'use client';

import { Skeleton } from '@/components/ui/skeleton';
import { Sun, Cloud, CloudRain, CloudSnow, CloudFog, Zap, MapPin } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import type { WeatherData, WeatherCondition } from '@/services/weather';

interface WeatherDisplayProps {
  weather: WeatherData | null;
  isLoading: boolean;
}

const weatherIconMap: Record<WeatherCondition, LucideIcon> = {
    sunny: Sun,
    cloudy: Cloud,
    rainy: CloudRain,
    snowy: CloudSnow,
    foggy: CloudFog,
    thunderstorm: Zap,
    drizzle: CloudRain,
    atmosphere: CloudFog,
};


export default function WeatherDisplay({ weather, isLoading }: WeatherDisplayProps) {

  if (isLoading) {
    return <WeatherSkeleton />;
  }

  // Render nothing if there is no weather data and not loading
  if (!weather) {
    return null;
  }

  const Icon = weatherIconMap[weather.condition] || Sun;

  return (
    <div className="flex w-full items-center justify-between gap-4 rounded-xl border border-primary/30 bg-primary/5 px-4 py-3 text-sm text-primary-foreground/90 shadow-sm animate-fade-in-up">
      <div className="flex items-center gap-3">
        <Icon className="h-6 w-6 text-primary" />
        <div>
          <p className="text-base font-semibold text-primary">{weather.temperature}°F</p>
          <p className="text-xs text-muted-foreground capitalize">{weather.description}</p>
        </div>
      </div>
      <div className="flex items-center gap-2 text-xs text-muted-foreground">
        <MapPin className="h-4 w-4" />
        <span className="font-medium capitalize">
          {weather.city
            ? `${weather.city}${weather.country ? `, ${weather.country}` : ''}`
            : 'Current location'}
        </span>
      </div>
    </div>
  );
}

export function WeatherSkeleton() {
    return (
         <div className="flex items-center justify-center gap-3 rounded-lg border bg-muted p-3 mb-6">
            <Skeleton className="h-5 w-5 rounded-full" />
            <Skeleton className="h-4 w-8" />
            <Skeleton className="h-4 w-16" />
        </div>
    )
}

