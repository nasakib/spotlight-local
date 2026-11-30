import { NextRequest } from 'next/server';

export async function GET(request: NextRequest) {
  const photoUrl = request.nextUrl.searchParams.get('url');
  if (!photoUrl) {
    return new Response('Missing photo URL', { status: 400 });
  }

  try {
    const response = await fetch(photoUrl, { cache: 'no-store' });
    if (!response.ok) {
      return new Response('Failed to fetch photo', { status: response.status });
    }

    const headers = new Headers(response.headers);
    headers.set('Cache-Control', 'public, max-age=86400');
    return new Response(response.body, {
      status: response.status,
      headers,
    });
  } catch {
    return new Response('Error fetching photo', { status: 500 });
  }
}

