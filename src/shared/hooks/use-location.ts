'use client';

import { useState, useEffect, useCallback, useRef } from 'react';

/**
 * Client-safe geohash encoder (no Node.js dependencies).
 * Uses the standard base32 geohash algorithm.
 */
const BASE32 = '0123456789bcdefghjkmnpqrstuvwxyz';

function clientGeohash(lat: number, lng: number, precision: number = 7): string {
  let minLat = -90, maxLat = 90;
  let minLng = -180, maxLng = 180;
  let hash = '';
  let isLng = true;
  let bit = 0;
  let ch = 0;

  while (hash.length < precision) {
    if (isLng) {
      const mid = (minLng + maxLng) / 2;
      if (lng >= mid) { ch |= (1 << (4 - bit)); minLng = mid; }
      else { maxLng = mid; }
    } else {
      const mid = (minLat + maxLat) / 2;
      if (lat >= mid) { ch |= (1 << (4 - bit)); minLat = mid; }
      else { maxLat = mid; }
    }
    isLng = !isLng;
    if (bit < 4) { bit++; }
    else { hash += BASE32[ch]; bit = 0; ch = 0; }
  }
  return hash;
}

/** Location precision level for privacy control. */
export type LocationPrecision = 'exact' | 'approximate' | 'hidden';

export interface UserLocation {
  latitude: number;
  longitude: number;
  geohash: string;
  accuracy: number;
  timestamp: number;
  precision: LocationPrecision;
}

interface UseLocationOptions {
  /** How the user wants their location shared. Defaults to 'exact'. */
  precision?: LocationPrecision;
  /** Geofence radius in meters. Triggers update when user exits this radius. Default: 3218 (2 miles). */
  geofenceRadiusMeters?: number;
  /** Whether to actively track. Setting false pauses tracking. */
  enabled?: boolean;
}

interface UseLocationReturn {
  location: UserLocation | null;
  error: string | null;
  permissionState: PermissionState | 'unknown';
  isTracking: boolean;
  requestPermission: () => void;
}

const TWO_MILES_METERS = 3218;

/**
 * Battery-efficient geofence-based location hook.
 * Instead of aggressive GPS polling, it:
 *  1. Gets an initial position once.
 *  2. Uses watchPosition with {enableHighAccuracy: false} to get coarse updates.
 *  3. Only triggers a "location changed" event when the user moves beyond
 *     the configured geofence radius (default 2 miles).
 *
 * This approach is dramatically more battery-efficient than interval-based polling
 * since the OS manages the watch internally and only wakes the JS thread on movement.
 *
 * Degrades gracefully if permission is denied or unavailable.
 */
export function useLocation(options: UseLocationOptions = {}): UseLocationReturn {
  const {
    precision = 'exact',
    geofenceRadiusMeters = TWO_MILES_METERS,
    enabled = true,
  } = options;

  const [location, setLocation] = useState<UserLocation | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [permissionState, setPermissionState] = useState<PermissionState | 'unknown'>('unknown');
  const [isTracking, setIsTracking] = useState(false);

  const anchorRef = useRef<{ lat: number; lng: number } | null>(null);
  const watchIdRef = useRef<number | null>(null);

  // Haversine distance in meters
  const getDistanceMeters = useCallback((lat1: number, lng1: number, lat2: number, lng2: number): number => {
    const R = 6371000;
    const dLat = ((lat2 - lat1) * Math.PI) / 180;
    const dLng = ((lng2 - lng1) * Math.PI) / 180;
    const a =
      Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos((lat1 * Math.PI) / 180) * Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLng / 2) * Math.sin(dLng / 2);
    return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  }, []);

  // Build a UserLocation from coordinates
  const buildLocation = useCallback((coords: GeolocationCoordinates): UserLocation => {
    const lat = coords.latitude;
    const lng = coords.longitude;

    // Approximate: round to ~0.01 degree (~1.1 km) for city-level precision
    const effectiveLat = precision === 'approximate' ? Math.round(lat * 100) / 100 : lat;
    const effectiveLng = precision === 'approximate' ? Math.round(lng * 100) / 100 : lng;

    // Use precision 5 for approximate (~5 km), 7 for exact (~150 m)
    const geohashPrecision = precision === 'approximate' ? 5 : 7;

    return {
      latitude: effectiveLat,
      longitude: effectiveLng,
      geohash: clientGeohash(effectiveLat, effectiveLng, geohashPrecision),
      accuracy: coords.accuracy,
      timestamp: Date.now(),
      precision,
    };
  }, [precision]);

  const fallbackToIpOrDefault = useCallback(async () => {
    try {
      const res = await fetch('/api/ip-location', { cache: 'no-store' });
      if (res.ok) {
        const data = await res.json();
        if (data?.coords?.lat && data?.coords?.lon) {
          const lat = data.coords.lat;
          const lng = data.coords.lon;
          const loc: UserLocation = {
            latitude: lat,
            longitude: lng,
            geohash: clientGeohash(lat, lng, precision === 'approximate' ? 5 : 7),
            accuracy: 5000,
            timestamp: Date.now(),
            precision,
          };
          setLocation(loc);
          setError(null);
          try {
            localStorage.setItem('sl_last_location', JSON.stringify(loc));
          } catch {
            // Ignore storage errors
          }
          return;
        }
      }
    } catch (e) {
      console.warn('[useLocation] IP location fallback failed:', e);
    }

    // Hard fallback to New York City centroids
    const lat = 40.7128;
    const lng = -74.0060;
    const loc: UserLocation = {
      latitude: lat,
      longitude: lng,
      geohash: clientGeohash(lat, lng, precision === 'approximate' ? 5 : 7),
      accuracy: 10000,
      timestamp: Date.now(),
      precision,
    };
    setLocation(loc);
    setError(null);
    try {
      localStorage.setItem('sl_last_location', JSON.stringify(loc));
    } catch {
      // Ignore storage errors
    }
  }, [precision]);

  // Handle a new position from the OS
  const handlePosition = useCallback((position: GeolocationPosition) => {
    const { latitude, longitude } = position.coords;

    // If we have an anchor, check if user has moved beyond the geofence radius
    if (anchorRef.current) {
      const distMoved = getDistanceMeters(
        anchorRef.current.lat, anchorRef.current.lng,
        latitude, longitude
      );

      // User is still inside geofence — skip update
      if (distMoved < geofenceRadiusMeters) return;
    }

    // User has exited the geofence (or this is the first reading)
    anchorRef.current = { lat: latitude, lng: longitude };
    const loc = buildLocation(position.coords);
    setLocation(loc);
    setError(null);

    // Persist to localStorage for offline access
    try {
      localStorage.setItem('sl_last_location', JSON.stringify(loc));
    } catch {
      // Storage quota exceeded — ignore
    }
  }, [geofenceRadiusMeters, getDistanceMeters, buildLocation]);

  const handleError = useCallback((err: GeolocationPositionError) => {
    switch (err.code) {
      case err.PERMISSION_DENIED:
        setError('Location permission denied. Enable it in your browser settings.');
        setPermissionState('denied');
        break;
      case err.POSITION_UNAVAILABLE:
        setError('Location unavailable. Try again later.');
        break;
      case err.TIMEOUT:
        setError('Location request timed out.');
        break;
      default:
        setError('An unknown location error occurred.');
    }
    setIsTracking(false);
    void fallbackToIpOrDefault();
  }, [fallbackToIpOrDefault]);

  // Check permission state on mount
  useEffect(() => {
    if (typeof navigator === 'undefined' || !navigator.permissions) {
      setPermissionState('unknown');
      return;
    }

    navigator.permissions.query({ name: 'geolocation' }).then((result) => {
      setPermissionState(result.state);
      result.addEventListener('change', () => {
        setPermissionState(result.state);
      });
    }).catch(() => {
      setPermissionState('unknown');
    });
  }, []);

  // Start/stop the watcher
  useEffect(() => {
    if (!enabled || precision === 'hidden') {
      // Clear existing watch
      if (watchIdRef.current !== null) {
        navigator.geolocation.clearWatch(watchIdRef.current);
        watchIdRef.current = null;
      }
      setIsTracking(false);
      return;
    }

    if (typeof navigator === 'undefined' || !('geolocation' in navigator)) {
      setError('Geolocation is not supported by your browser.');
      void fallbackToIpOrDefault();
      return;
    }

    // Attempt to load last known location immediately
    try {
      const cached = localStorage.getItem('sl_last_location');
      if (cached && !location) {
        const parsed = JSON.parse(cached) as UserLocation;
        if (parsed.latitude && parsed.longitude) {
          setLocation(parsed);
        }
      }
    } catch {
      // Ignore parse errors
    }

    // Proactive check: if permission is explicitly denied, fall back immediately
    if (permissionState === 'denied') {
      void fallbackToIpOrDefault();
      return;
    }

    setIsTracking(true);

    // Use watchPosition with low accuracy for battery efficiency
    // The OS will batch updates and wake us only on significant movement
    const id = navigator.geolocation.watchPosition(
      handlePosition,
      handleError,
      {
        enableHighAccuracy: false, // Battery-efficient coarse location
        maximumAge: 60_000,        // Accept positions up to 1 min old
        timeout: 10_000,           // 10 second timeout for quicker fallback
      }
    );

    watchIdRef.current = id;

    return () => {
      navigator.geolocation.clearWatch(id);
      watchIdRef.current = null;
      setIsTracking(false);
    };
  }, [enabled, precision, handlePosition, handleError, location, permissionState, fallbackToIpOrDefault]);

  const requestPermission = useCallback(() => {
    if (typeof navigator === 'undefined' || !('geolocation' in navigator)) return;
    // Trigger permission prompt by requesting a single position
    navigator.geolocation.getCurrentPosition(
      handlePosition,
      handleError,
      { enableHighAccuracy: false, timeout: 10_000 }
    );
  }, [handlePosition, handleError]);

  return { location, error, permissionState, isTracking, requestPermission };
}

