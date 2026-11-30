
'use client';

import { createContext, useContext, useState, useEffect, ReactNode, useMemo } from 'react';
import { useDebounce } from 'use-debounce';
import { getWeather } from '@/services/weather';
import type { WeatherData } from '@/services/weather';

type TimeOfDay = 'sunrise' | 'day' | 'afternoon' | 'sunset' | 'night';

interface WeatherContextType {
  weather: WeatherData | null;
  location: string;
  setLocation: (location: string) => void;
  isWeatherLoading: boolean;
  timeOfDay: TimeOfDay;
}

const WeatherContext = createContext<WeatherContextType | undefined>(undefined);

function getHourInTimezone(timezoneOffsetSeconds: number): number {
  const secondsPerDay = 86400;
  const secondsPerHour = 3600;
  // Double modulo keeps values in [0, secondsPerDay) even for negative UTC offsets.
  const secondsIntoLocalDay =
    ((((Math.floor(Date.now() / 1000) + timezoneOffsetSeconds) % secondsPerDay) + secondsPerDay) %
      secondsPerDay);
  return Math.floor(secondsIntoLocalDay / secondsPerHour);
}

function getCurrentTimeOfDay(timezoneOffsetSeconds?: number): TimeOfDay {
  const hour = typeof timezoneOffsetSeconds === 'number'
    ? getHourInTimezone(timezoneOffsetSeconds)
    : new Date().getHours();
  if (hour >= 5 && hour < 8) return 'sunrise';
  if (hour >= 8 && hour < 16) return 'day';
  if (hour >= 16 && hour < 18) return 'afternoon';
  if (hour >= 18 && hour < 20) return 'sunset';
  return 'night';
}

export const WeatherProvider = ({ children }: { children: ReactNode }) => {
  const [weather, setWeather] = useState<WeatherData | null>(null);
  const [location, setLocation] = useState('');
  const [isWeatherLoading, setIsWeatherLoading] = useState(false);
  const [debouncedLocation] = useDebounce(location, 500);
  // Default to a neutral theme until we're on the client so SSR and CSR markup match
  const [timeOfDay, setTimeOfDay] = useState<TimeOfDay>('day');

  useEffect(() => {
    const fetchWeatherData = async () => {
      if (debouncedLocation) {
        setIsWeatherLoading(true);
        try {
          const data = await getWeather(debouncedLocation);
          setWeather(data);
        } catch (error) {
          console.error("Failed to fetch weather", error);
          setWeather(null);
        } finally {
          setIsWeatherLoading(false);
        }
      } else {
        setWeather(null);
      }
    };
    fetchWeatherData();
  }, [debouncedLocation]);

  useEffect(() => {
    const updateTimeOfDay = () => {
      setTimeOfDay(getCurrentTimeOfDay(weather?.timezoneOffsetSeconds));
    };
    // Sync immediately on mount, then update every minute
    updateTimeOfDay();
    const interval = setInterval(() => {
      updateTimeOfDay();
    }, 60000);
    return () => clearInterval(interval);
  }, [weather?.timezoneOffsetSeconds]);

  const value = useMemo(() => ({
    weather,
    location,
    setLocation,
    isWeatherLoading,
    timeOfDay,
  }), [weather, location, isWeatherLoading, timeOfDay]);

  return (
    <WeatherContext.Provider value={value}>
      {children}
    </WeatherContext.Provider>
  );
};

export const useWeather = (): WeatherContextType => {
  const context = useContext(WeatherContext);
  if (context === undefined) {
    throw new Error('useWeather must be used within a WeatherProvider');
  }
  return context;
};

