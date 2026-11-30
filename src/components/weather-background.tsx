
'use client';

import React from 'react';
import { cn } from '@/shared/utils';
import { useWeather } from '@/shared/providers/weather';
import { useTheme } from 'next-themes';
import { getCurrentHoliday } from '@/shared/theme/holidays';

const MOBILE_WEATHER_MEDIA_QUERY = '(max-width: 767px)';

const Star = ({ style }: { style: React.CSSProperties }) => {
    return <div className="star" style={style} />;
};

// Simple constellation patterns. [top, left]
const CONSTELLATIONS = {
    "big-dipper": [
        [10, 20], [12, 28], [15, 35], [20, 33], [25, 38], [28, 45], [23, 48]
    ],
    "orion": [
        [50, 70], [55, 75], [60, 80], [62, 73], [65, 68], [75, 65], [78, 72]
    ],
    "cassiopeia": [
        [25, 85], [30, 88], [35, 84], [40, 87], [45, 90]
    ],
    "southern-cross": [
        [70, 20], [80, 22], [75, 28], [85, 30]
    ],
    "cygnus": [
        [15, 60], [25, 65], [35, 70], [25, 55], [25, 75]
    ],
    "pleiades": [
        [12, 75], [14, 77], [16, 74], [13, 72], [15, 71], [17, 73]
    ],
    "ursa-minor": [
        [5, 10], [8, 12], [11, 15], [10, 18], [14, 20], [18, 17], [16, 14]
    ]
}

/**
 * Calculates the moon phase.
 * @param date The current date.
 * @returns A value between 0 and 1, where 0 is new moon, 0.5 is full moon.
 */
const getMoonPhase = (date: Date): number => {
    let year = date.getFullYear();
    let month = date.getMonth() + 1;
    const day = date.getDate();

    // Simplified calculation, accurate enough for a visual effect
    let c = 0, e = 0, jd = 0, b = 0;

    if (month < 3) {
        year--;
        month += 12;
    }

    ++month;
    c = 365.25 * year;
    e = 30.6 * month;
    jd = c + e + day - 694039.09; // Julian date
    jd /= 29.5305882; // divide by the moon cycle
    b = parseInt(jd.toString()); // int(jd) -> b, take integer part of jd
    jd -= b; // subtract integer part to leave fractional part
    b = Math.round(jd * 8); // scale fraction from 0-8 and round

    if (b >= 8) {
        b = 0; // 0 and 8 are the same phase
    }

    // Return a value from 0 (new) to 7 (waning crescent)
    return b;
};

const getMoonStyle = (phase: number): React.CSSProperties => {
    const size = 50; // Moon diameter in pixels
    let boxShadow = `0 0 15px #f5f3ce`;

    // 0: New Moon (dark)
    // 1: Waxing Crescent
    // 2: First Quarter
    // 3: Waxing Gibbous
    // 4: Full Moon
    // 5: Waning Gibbous
    // 6: Last Quarter
    // 7: Waning Crescent

    if (phase === 0) { // New Moon
        return { backgroundColor: '#1a202c', boxShadow: 'none' }; // Dark sky color
    }
    if (phase === 4) { // Full Moon
         return {
            backgroundColor: '#f5f3ce',
            boxShadow: `0 0 15px #f5f3ce, 0 0 30px #f5f3ce`,
        };
    }

    const quarter = size / 2;
    let xOffset = 0;

    if (phase === 1) xOffset = -quarter; // Waxing Crescent
    if (phase === 2) xOffset = 0;      // First Quarter
    if (phase === 3) xOffset = quarter;  // Waxing Gibbous
    
    if (phase === 5) xOffset = -quarter; // Waning Gibbous
    if (phase === 6) xOffset = 0;      // Last Quarter
    if (phase === 7) xOffset = quarter;  // Waning Crescent

    // The shadow color that creates the dark side
    const darkSideColor = '#1a202c'; 

    if (phase > 0 && phase < 4) { // Waxing phases
         boxShadow += `, inset ${xOffset}px 0 0 0 ${darkSideColor}`;
    } else if (phase > 4) { // Waning phases
        boxShadow += `, inset ${xOffset}px 0 0 0 #f5f3ce`;
        return {
            backgroundColor: darkSideColor,
            boxShadow,
        }
    }
    
    return {
        backgroundColor: '#f5f3ce',
        boxShadow,
    };
}


const WeatherBackground = () => {
    const { weather, timeOfDay: actualTimeOfDay } = useWeather();
    const { theme, resolvedTheme } = useTheme();
    const [moonPhase, setMoonPhase] = React.useState(0);
    const [hasMounted, setHasMounted] = React.useState(false);
    const [isCompactViewport, setIsCompactViewport] = React.useState(false);
    const holiday = React.useMemo(() => getCurrentHoliday(), []);

    const timeOfDay = hasMounted && (theme === 'dark' || (theme === 'system' && resolvedTheme === 'dark')) ? 'night' : actualTimeOfDay;

    const particleBudget = React.useMemo(() => ({
        stars: isCompactViewport ? 120 : 400,
        rain: isCompactViewport ? 18 : 50,
        snow: isCompactViewport ? 20 : 50,
        lightClouds: isCompactViewport ? 2 : 3,
        heavyClouds: isCompactViewport ? 3 : 6,
        birds: isCompactViewport ? 3 : 7,
        bats: isCompactViewport ? 4 : 8,
        constellationCount: isCompactViewport ? 3 : Object.keys(CONSTELLATIONS).length,
    }), [isCompactViewport]);

    const starField = React.useMemo(
        () =>
            Array.from({ length: particleBudget.stars }).map((_, i) => ({
                key: `star-${i}`,
                style: {
                    top: `${Math.random() * 100}%`,
                    left: `${Math.random() * 100}%`,
                    animationDelay: `${Math.random() * 10}s`,
                    animationDuration: `${0.8 + Math.random() * 3}s`,
                    opacity: 0.3 + Math.random() * 0.5,
                    transform: `scale(${0.2 + Math.random() * 0.8})`,
                } as React.CSSProperties,
            })),
        [particleBudget.stars]
    );

    React.useEffect(() => {
        setHasMounted(true);
        setMoonPhase(getMoonPhase(new Date()));
    }, []);

    React.useEffect(() => {
        if (typeof window === 'undefined') return;

        const mediaQuery = window.matchMedia(MOBILE_WEATHER_MEDIA_QUERY);
        const updateViewportBudget = () => setIsCompactViewport(mediaQuery.matches);

        updateViewportBudget();

        if (typeof mediaQuery.addEventListener === 'function') {
            mediaQuery.addEventListener('change', updateViewportBudget);
            return () => mediaQuery.removeEventListener('change', updateViewportBudget);
        }

        mediaQuery.addListener(updateViewportBudget);
        return () => mediaQuery.removeListener(updateViewportBudget);
    }, []);

    const renderSprites = () => {
    if (!hasMounted) return null;

    const timeSprites = [];
    // Sun or Moon
    if (timeOfDay !== 'night') {
        timeSprites.push(
            <div key="sun-beams" className={cn('sun-beams', `sun-beams-${timeOfDay}`)} />,
            <div key="sun-halo" className={cn('sun-halo', `sun-halo-${timeOfDay}`)} />,
            <div key="sun" className={cn('sun', `sun-${timeOfDay}`)} />
        );
    } else {
        timeSprites.push(<div key="moon" className="moon" style={getMoonStyle(moonPhase)} />);
    }

    const weatherSprites = [];
    const isBrightDay = timeOfDay === 'day' || timeOfDay === 'afternoon';
    if (isBrightDay) {
        weatherSprites.push(<div key="sky-shimmer" className="sky-shimmer" />);
        for (let i = 0; i < (isCompactViewport ? 8 : 16); i++) {
            weatherSprites.push(
                <div
                    key={`day-sparkle-${i}`}
                    className="day-sparkle"
                    style={{
                        top: `${18 + Math.random() * 62}%`,
                        left: `${Math.random() * 100}%`,
                        animationDelay: `${Math.random() * 7}s`,
                        animationDuration: `${5 + Math.random() * 5}s`,
                    }}
                />
            );
        }
    }

    // Birds during the day
    if (isBrightDay) {
        for (let i = 0; i < particleBudget.birds; i++) {
            weatherSprites.push(
                <div 
                    key={`bird-${i}`} 
                    className="bird-flight"
                    style={{
                        top: `${10 + Math.random() * 40}%`,
                        animationDuration: `${15 + Math.random() * 15}s`,
                        animationDelay: `${Math.random() * 10}s`,
                        transform: `scale(${0.5 + Math.random() * 0.5})`
                    }}
                >
                    <svg viewBox="0 0 24 24" width="24" height="24" className="text-primary opacity-60 fill-current">
                        <path d="M2.3,12.3 C4.1,10.1 6.5,8.8 9.3,8.4 C9.7,8.3 10.1,8.3 10.5,8.3 C11.3,8.3 12.1,8.4 12.8,8.6 C13.7,8.8 14.6,9.3 15.5,9.9 C16.5,10.6 17.6,11.5 18.7,12.6 C19.5,13.4 20.2,14.3 20.9,15.2 C21.4,15.9 21.8,16.6 22.2,17.2 C21.9,17.4 21.6,17.5 21.2,17.6 C19.5,17.9 17.8,17.4 16.2,16.5 C14.9,15.8 13.7,14.9 12.7,13.8 C12.1,13.2 11.5,12.6 10.8,12.0 C10.1,11.4 9.4,10.9 8.6,10.5 C7.9,10.1 7.1,9.8 6.3,9.7 C5.5,9.5 4.7,9.5 3.9,9.5 C3.3,9.6 2.8,9.7 2.3,9.8 C2.3,10.6 2.3,11.4 2.3,12.3 Z" />
                        <path d="M12,12 C13.5,10 15.5,8.5 17.8,7.7 C18.2,7.6 18.6,7.5 19,7.5 C19.7,7.4 20.4,7.4 21.1,7.5 C21.9,7.6 22.7,7.9 23.5,8.3 C24.4,8.8 25.3,9.4 26.3,10.2 C27.1,10.8 27.8,11.5 28.5,12.2 C28.9,12.6 29.3,13.0 29.6,13.4 C29.4,13.6 29.2,13.8 28.9,13.9 C27.5,14.5 26.1,14.3 24.8,13.6 C23.7,13.0 22.6,12.2 21.6,11.3 C21.1,10.8 20.6,10.3 20.0,9.8 C19.4,9.3 18.7,8.9 18.1,8.6 C17.4,8.3 16.7,8.0 16.0,7.9 C15.3,7.8 14.6,7.8 13.9,7.9 C13.3,8.0 12.7,8.1 12.1,8.2 M2.3,12.3 C4.1,10.1 6.5,8.8 9.3,8.4 C9.7,8.3 10.1,8.3 10.5,8.3 C11.3,8.3 12.1,8.4 12.8,8.6 C13.7,8.8 14.6,9.3 15.5,9.9 C16.5,10.6 17.6,11.5 18.7,12.6 C19.5,13.4 20.2,14.3 20.9,15.2 C21.4,15.9 21.8,16.6 22.2,17.2 C21.9,17.4 21.6,17.5 21.2,17.6 C19.5,17.9 17.8,17.4 16.2,16.5 C14.9,15.8 13.7,14.9 12.7,13.8 C12.1,13.2 11.5,12.6 10.8,12.0 C10.1,11.4 9.4,10.9 8.6,10.5 C7.9,10.1 7.1,9.8 6.3,9.7 C5.5,9.5 4.7,9.5 3.9,9.5 C3.3,9.6 2.8,9.7 2.3,9.8 C2.3,10.6 2.3,11.4 2.3,12.3 Z" />
                    </svg>
                </div>
            );
        }
    }

    // Stars and constellations should remain consistent on every page while
    // dark-sky conditions are active.
    const isDarkVibe = timeOfDay === 'night' || timeOfDay === 'sunset' || timeOfDay === 'sunrise';
    if (isDarkVibe) {
        for (const star of starField) {
            weatherSprites.push(<Star key={star.key} style={star.style} />);
        }

        Object.entries(CONSTELLATIONS).slice(0, particleBudget.constellationCount).forEach(([name, points]) => {
            weatherSprites.push(
                <svg key={`constellation-svg-${name}`} className="absolute top-0 left-0 w-full h-full pointer-events-none opacity-20">
                    {points.map((point, i) => {
                        if (i === points.length - 1) return null;
                        const nextPoint = points[i + 1];
                        return (
                            <line
                                key={`line-${name}-${i}`}
                                x1={`${point[1]}%`}
                                y1={`${point[0]}%`}
                                x2={`${nextPoint[1]}%`}
                                y2={`${nextPoint[0]}%`}
                                stroke="white"
                                strokeWidth="0.5"
                                className="animate-pulse"
                                style={{ animationDuration: '4s' }}
                            />
                        );
                    })}
                </svg>
            );

            points.forEach(([top, left], index) => {
                weatherSprites.push(
                    <Star
                        key={`${name}-${index}`}
                        style={{
                            top: `${top}%`,
                            left: `${left}%`,
                            animationDelay: `${Math.random() * 2}s`,
                            boxShadow: '0 0 8px 1px white',
                            transform: 'scale(1.2)',
                            zIndex: 1,
                        }}
                    />
                );
            });
        });

        // Bats during the night
        for (let i = 0; i < particleBudget.bats; i++) {
            weatherSprites.push(
                <div 
                    key={`bat-${i}`} 
                    className="bat-flight"
                    style={{
                        top: `${15 + Math.random() * 50}%`,
                        animationDuration: `${10 + Math.random() * 10}s`,
                        animationDelay: `${Math.random() * 8}s`,
                        transform: `scale(${0.6 + Math.random() * 0.6})`
                    }}
                >
                    <svg viewBox="0 0 24 24" width="24" height="24" className="text-primary opacity-50 fill-current">
                        <path d="M12 4.2C12 4.2 10.5 7.5 8 7.5C5.5 7.5 2 4.5 2 4.5C2 4.5 4 10 6 12C8 14 11 16 12 18C13 16 16 14 18 12C20 10 22 4.5 22 4.5C22 4.5 18.5 7.5 16 7.5C13.5 7.5 12 4.2 12 4.2ZM12 8C12 8 11.5 9.5 10 9.5C8.5 9.5 7 8 7 8C7 8 8 11 9.5 12C11 13 11.5 14 12 15C12.5 14 13 13 14.5 12C16 11 17 8 17 8C17 8 15.5 9.5 14 9.5C12.5 9.5 12 8 12 8Z" />
                    </svg>
                </div>
            );
        }
    }

    if (weather) {
        // Base clouds for most weathers to reflect atmospheric conditions
        const isHeavyCloud = weather.condition === 'cloudy' || weather.condition === 'foggy' || weather.condition === 'atmosphere' || weather.condition === 'drizzle' || weather.condition === 'rainy' || weather.condition === 'thunderstorm' || weather.condition === 'snowy';
        const cloudCount = isHeavyCloud ? particleBudget.heavyClouds : particleBudget.lightClouds;

        for (let i = 0; i < cloudCount; i++) {
            weatherSprites.push(
                <div 
                    key={`cloud-${i}`} 
                    className="cloud" 
                    style={{ 
                        top: `${10 + (i * 12)}%`, 
                        animationDuration: `${60 + (i * 10)}s`, 
                        animationDelay: `-${i * 15}s`,
                        opacity: isHeavyCloud ? 0.6 : 0.3
                    }} 
                />
            );
        }

        // Rain
        if (weather.condition === 'rainy' || weather.condition === 'drizzle' || weather.condition === 'thunderstorm') {
            for(let i=0; i<particleBudget.rain; i++) {
                weatherSprites.push(<div key={`rain${i}`} className="rain-drop" style={{
                    left: `${Math.random() * 100}%`,
                    animationDuration: `${0.5 + Math.random() * 0.5}s`,
                    animationDelay: `${Math.random() * 5}s`,
                }} />);
            }
        }
        
        // Snow
        if (weather.condition === 'snowy') {
            for(let i=0; i<particleBudget.snow; i++) {
                weatherSprites.push(<div key={`snow${i}`} className="snow-flake" style={{
                    left: `${Math.random() * 100}%`,
                    animationDuration: `${5 + Math.random() * 5}s`,
                    animationDelay: `${Math.random() * 10}s`,
                }} />);
            }
        }
    }

    if (holiday.theme !== 'none' && holiday.spriteCount > 0) {
        for(let i = 0; i < holiday.spriteCount; i++) {
            weatherSprites.push(
                <div key={`holiday-${holiday.theme}-${i}`} className="holiday-sprite" style={{
                    left: `${Math.random() * 100}%`,
                    animationDuration: `${10 + Math.random() * 15}s`,
                    animationDelay: `${Math.random() * 10}s`,
                    transform: `scale(${0.5 + Math.random() * 1})`,
                    top: holiday.spriteType === 'jack-o-lantern' || holiday.spriteType === 'firework' ? `${80 + Math.random() * 15}%` : '-10%'
                }}>
                    {holiday.spriteType === 'jack-o-lantern' && <span className="text-2xl drop-shadow-lg opacity-80 mix-blend-overlay">🎃</span>}
                    {holiday.spriteType === 'snowflake' && <span className="text-xl drop-shadow-md text-white opacity-70 blur-[0.5px]">❄️</span>}
                    {holiday.spriteType === 'heart' && <span className="text-xl drop-shadow-md text-pink-400 opacity-60 mix-blend-screen animate-pulse">💕</span>}
                    {holiday.spriteType === 'firework' && <span className="text-2xl drop-shadow-xl opacity-70 mix-blend-screen animate-bounce">🎆</span>}
                </div>
            );
        }
    }

    return [...timeSprites, ...weatherSprites];
    };

  return (
    <div className="weather-bg">
      <div className={cn('gradient-overlay gradient-day', hasMounted && timeOfDay === 'day' && 'active')} />
      <div className={cn('gradient-overlay gradient-night', hasMounted && timeOfDay === 'night' && 'active')} />
      <div className={cn('gradient-overlay gradient-sunrise', hasMounted && timeOfDay === 'sunrise' && 'active')} />
      <div className={cn('gradient-overlay gradient-sunset', hasMounted && timeOfDay === 'sunset' && 'active')} />
      <div className={cn('gradient-overlay gradient-afternoon', hasMounted && timeOfDay === 'afternoon' && 'active')} />
      <div className="blur-overlay" />
      <div className="sprites-container">
        {renderSprites()}
      </div>
    </div>
  );
};

export default WeatherBackground;

