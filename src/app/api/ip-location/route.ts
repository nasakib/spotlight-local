import { NextRequest, NextResponse } from 'next/server';
import { apiErrorResponse, enforceRateLimit } from '@/lib/http/api-guard';

type ProviderResult = {
  lat?: number;
  lon?: number;
  city?: string;
  region?: string;
  country?: string;
};

type Provider = {
  url: string;
  extract: (json: unknown) => ProviderResult | null;
};

const PROVIDER_TIMEOUT_MS = 2500;

const toNumber = (value: unknown): number | undefined => {
  const parsed =
    typeof value === 'number'
      ? value
      : typeof value === 'string' && value.trim()
        ? Number(value)
        : undefined;
  return typeof parsed === 'number' && Number.isFinite(parsed) ? parsed : undefined;
};

const toStringValue = (value: unknown): string | undefined =>
  typeof value === 'string' && value.trim().length > 0 ? value.trim() : undefined;

const headerValues = (headers: Headers, keys: string[]): string | undefined => {
  for (const key of keys) {
    const value = toStringValue(headers.get(key));
    if (value) {
      return value;
    }
  }
  return undefined;
};

const headerLocation = (request: NextRequest): ProviderResult | null => {
  const city = headerValues(request.headers, [
    'x-vercel-ip-city',
    'x-appengine-city',
    'cf-ipcity',
    'cf-ip-city',
    'x-geo-city',
  ]);
  const region = headerValues(request.headers, [
    'x-vercel-ip-country-region',
    'x-appengine-region',
    'cf-region-code',
    'x-geo-region',
  ]);
  const country = headerValues(request.headers, [
    'x-vercel-ip-country',
    'x-appengine-country',
    'cf-ipcountry',
    'x-geo-country',
  ]);
  const latLong = headerValues(request.headers, ['x-appengine-citylatlong', 'x-geo-latlong']);
  const [latText, lonText] = latLong?.split(',').map((part) => part.trim()) ?? [];

  const result: ProviderResult = {
    city,
    region,
    country,
    lat: toNumber(latText),
    lon: toNumber(lonText),
  };

  return formatLocation(result) ? result : null;
};

const providers: Provider[] = [
  {
    url: 'https://ipapi.co/json/',
    extract: (json) => {
      if (typeof json === 'object' && json !== null) {
        const payload = json as Record<string, unknown>;
        return {
          lat: toNumber(payload.latitude),
          lon: toNumber(payload.longitude),
          city: toStringValue(payload.city),
          region: toStringValue(payload.region),
          country: toStringValue(payload.country_name ?? payload.country),
        };
      }
      return null;
    },
  },
  {
    url: 'https://ipwho.is/',
    extract: (json) => {
      if (typeof json === 'object' && json !== null) {
        const payload = json as Record<string, unknown>;
        if (payload.success === false) {
          return null;
        }
        return {
          lat: toNumber(payload.latitude),
          lon: toNumber(payload.longitude),
          city: toStringValue(payload.city),
          region: toStringValue(payload.region),
          country: toStringValue(payload.country),
        };
      }
      return null;
    },
  },
  {
    url: 'https://get.geojs.io/v1/ip/geo.json',
    extract: (json) => {
      if (typeof json === 'object' && json !== null) {
        const payload = json as Record<string, unknown>;
        return {
          lat: toNumber(payload.latitude),
          lon: toNumber(payload.longitude),
          city: toStringValue(payload.city),
          region: toStringValue(payload.region),
          country: toStringValue(payload.country),
        };
      }
      return null;
    },
  },
];

const formatLocation = (result: ProviderResult): { label: string; coords?: { lat: number; lon: number } } | null => {
  const parts = [result.city, result.region, result.country].filter(
    (part): part is string => Boolean(part && part.trim())
  );
  const hasCoords = typeof result.lat === 'number' && typeof result.lon === 'number';
  if (parts.length === 0 && !hasCoords) {
    return null;
  }

  const coords = hasCoords ? { lat: result.lat!, lon: result.lon! } : undefined;
  const label =
    parts.length > 0 ? parts.join(', ') : `${coords!.lat.toFixed(4)},${coords!.lon.toFixed(4)}`;

  return { label, coords };
};

const getClientIp = (request: NextRequest): string | null => {
  const forwardedFor = request.headers.get('x-forwarded-for');
  if (forwardedFor) {
    const ip = forwardedFor.split(',')[0].trim();
    if (ip && ip !== '::1' && ip !== '127.0.0.1') {
      return ip;
    }
  }
  const realIp = request.headers.get('x-real-ip');
  if (realIp) {
    return realIp.trim();
  }
  return (request as NextRequest & { ip?: string }).ip || null;
};

const getProviderUrl = (url: string, ip: string): string => {
  if (url.includes('ipapi.co')) {
    return `https://ipapi.co/${ip}/json/`;
  }
  if (url.includes('ipwho.is')) {
    return `https://ipwho.is/${ip}`;
  }
  if (url.includes('geojs.io')) {
    return `https://get.geojs.io/v1/ip/geo/${ip}.json`;
  }
  return url;
};

export async function GET(request: NextRequest) {
  const forwarded = request.headers.get('x-forwarded-for');
  const key = forwarded ? forwarded.split(',')[0].trim() : request.headers.get('x-real-ip') || 'unknown';
  try {
    enforceRateLimit(`ip-location:${key}`, 120, 60_000);
  } catch (error: unknown) {
    return apiErrorResponse(error);
  }
  const fromHeaders = headerLocation(request);
  if (fromHeaders) {
    const formatted = formatLocation(fromHeaders);
    if (formatted) {
      return NextResponse.json({
        location: formatted.label,
        coords: formatted.coords,
        source: 'request-headers',
      });
    }
  }

  const clientIp = getClientIp(request);

  for (const provider of providers) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), PROVIDER_TIMEOUT_MS);

    try {
      const targetUrl = clientIp ? getProviderUrl(provider.url, clientIp) : provider.url;
      const response = await fetch(targetUrl, {
        cache: 'no-store',
        signal: controller.signal,
      });
      if (!response.ok) {
        continue;
      }
      const json = await response.json();
      const result = provider.extract(json);
      if (!result) {
        continue;
      }
      const formatted = formatLocation(result);
      if (!formatted) {
        continue;
      }

      return NextResponse.json({
        location: formatted.label,
        coords: formatted.coords,
        source: targetUrl,
      });
    } catch {
      // swallow and try next provider
    } finally {
      clearTimeout(timeout);
    }
  }

  return NextResponse.json(
    {
      error:
        'Unable to determine approximate location from network metadata. Please enter your location manually.',
    },
    { status: 502 }
  );
}

