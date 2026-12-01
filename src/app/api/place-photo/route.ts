import { NextRequest, NextResponse } from 'next/server';
import { findPlaceImage } from '@/lib/place-images';
import { ApiError, apiErrorResponse, clientIp, enforceRateLimit } from '@/lib/http/api-guard';

export const dynamic = 'force-dynamic';

// Only these hosts may be proxied. Prevents the route from becoming an open proxy.
const ALLOWED_HOSTS = [
  'maps.googleapis.com',
  'lh3.googleusercontent.com',
  'lh4.googleusercontent.com',
  'lh5.googleusercontent.com',
  'lh6.googleusercontent.com',
  'firebasestorage.googleapis.com',
  'images.unsplash.com',
  'upload.wikimedia.org',
  'thumb.wikimedia.org',
  'commons.wikimedia.org',
];

function isAllowed(raw: string): boolean {
  try {
    const url = new URL(raw);
    if (url.protocol !== 'https:') return false;
    if (url.hostname.endsWith('.firebasestorage.app')) return true;
    if (url.hostname.endsWith('.blob.core.windows.net')) return true;
    return ALLOWED_HOSTS.includes(url.hostname);
  } catch {
    return false;
  }
}

async function streamImage(source: string): Promise<Response> {
  const response = await fetch(source, {
    cache: 'no-store',
    headers: { 'User-Agent': 'SpotlightLocal/1.0 (+https://www.spotlight-local.xyz)' },
  });
  if (!response.ok) return new Response('Failed to fetch photo', { status: response.status });

  const headers = new Headers();
  headers.set('Content-Type', response.headers.get('content-type') || 'image/jpeg');
  headers.set('Cache-Control', 'public, max-age=86400, stale-while-revalidate=604800');
  return new Response(response.body, { status: 200, headers });
}

export async function GET(request: NextRequest) {
  try {
    enforceRateLimit(`place-photo:${clientIp(request)}`, 300, 60_000);
  } catch (error: unknown) {
    if (error instanceof ApiError) {
      return NextResponse.json({ error: error.message }, { status: error.status, headers: error.headers });
    }
    return apiErrorResponse(error);
  }
  const photoUrl = request.nextUrl.searchParams.get('url');
  if (photoUrl) {
    if (!isAllowed(photoUrl)) return new Response('Host not allowed', { status: 400 });
    try {
      return await streamImage(photoUrl);
    } catch {
      return new Response('Error fetching photo', { status: 502 });
    }
  }

  // No direct URL: resolve a representative photo by place name.
  const name = request.nextUrl.searchParams.get('name');
  const address = request.nextUrl.searchParams.get('address') || undefined;
  if (!name) return new Response('Missing photo URL or place name', { status: 400 });

  try {
    const resolved = await findPlaceImage(name, address);
    if (!resolved) return new Response('No photo found', { status: 404 });
    return await streamImage(resolved);
  } catch {
    return new Response('No photo found', { status: 404 });
  }
}
