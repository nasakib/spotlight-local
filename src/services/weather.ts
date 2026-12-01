
'use server';

import { withCache } from '@/lib/cache';
import { createLogger } from '@/lib/logger';

const log = createLogger('weather');

export type WeatherCondition = 'sunny' | 'cloudy' | 'rainy' | 'snowy' | 'foggy' | 'thunderstorm' | 'drizzle' | 'atmosphere';

export interface WeatherData {
    condition: WeatherCondition;
    temperature: number;
    description: string;
    city?: string;
    country?: string;
    timezoneOffsetSeconds?: number;
}

const isLatLng = (str: string) => {
    if (!str) return false;
    const regex = /^-?([1-8]?\d(\.\d+)?|90(\.0+)?),\s*-?(180(\.0+)?|((1[0-7]\d)|([1-9]?\d))(\.\d+)?)$/;
    return regex.test(str.replace(/\s/g, ''));
};

const mapCondition = (main: string): WeatherCondition => {
    const lowerMain = main.toLowerCase();
    switch (lowerMain) {
        case 'thunderstorm':
            return 'thunderstorm';
        case 'drizzle':
            return 'drizzle';
        case 'rain':
            return 'rainy';
        case 'snow':
            return 'snowy';
        case 'clear':
            return 'sunny';
        case 'clouds':
            return 'cloudy';
        case 'mist':
        case 'smoke':
        case 'haze':
        case 'dust':
        case 'fog':
        case 'sand':
        case 'ash':
        case 'squall':
        case 'tornado':
             return 'foggy';
        default:
            return 'sunny';
    }
};

/**
 * Gets real weather data from the OpenWeatherMap API.
 * In a real app, this would call a weather API.
 * @param locationQuery A string describing the location (e.g., "San Francisco, CA", "37.77,-122.41").
 * @returns A WeatherData object or null if an error occurs.
 */
export async function getWeather(locationQuery: string): Promise<WeatherData | null> {
    const apiKey = process.env.OPENWEATHERMAP_API_KEY;
    if (!apiKey) {
        log.warn("Weather requested but OPENWEATHERMAP_API_KEY is missing. Run `npm run check-weather` after configuring your key to enable this feature.");
        return null;
    }
    
    if (!locationQuery || typeof locationQuery !== 'string' || locationQuery.trim() === '') {
        return null;
    }

    // Placeholder labels from the UI are not real cities; skip the API call.
    if (/^(unknown|your location|current location|here)$/i.test(locationQuery.trim())) {
        return null;
    }
    
    return withCache(`weather:${locationQuery}`, 15 * 60 * 1000, async () => {
        let url = '';
        
        if (isLatLng(locationQuery)) {
            const [lat, lon] = locationQuery.split(',');
            url = `https://api.openweathermap.org/data/2.5/weather?lat=${lat.trim()}&lon=${lon.trim()}&appid=${apiKey}&units=imperial`;
        } else {
            url = `https://api.openweathermap.org/data/2.5/weather?q=${encodeURIComponent(locationQuery)}&appid=${apiKey}&units=imperial`;
        }

        try {
            const response = await fetch(url, { next: { revalidate: 600 } }); // Revalidate every 10 minutes
            if (!response.ok) {
                const errorData = await response.json();
                if (response.status === 401) {
                     throw new Error(`The \`OPENWEATHERMAP_API_KEY\` is invalid. Please check your .env file. Original error: ${errorData.message}`);
                }
                // Don't throw here for other errors, just return null so the UI can handle it gracefully.
                log.warn(`OpenWeatherMap request failed (${response.status}): ${errorData.message ?? 'Unknown error'}`);
                return null;
            }
            const data = await response.json();
            
            const condition = mapCondition(data.weather[0].main);

            return {
                condition,
                temperature: Math.round(data.main.temp),
                description: data.weather[0].description,
                city: data.name,
                country: data.sys?.country,
                timezoneOffsetSeconds: typeof data.timezone === 'number' ? data.timezone : undefined,
            };

        } catch (error: unknown) {
            log.error('Unexpected error while fetching weather data:', error);
            return null;
        }
    });
}

