import { NextResponse } from 'next/server';
import { verifyIdToken } from '@/lib/server-auth';
import { rateLimit } from './rate-limit';

/** Best-effort client IP behind the Container Apps / Front Door ingress. */
export function clientIp(request: Request): string {
  const fwd = request.headers.get('x-forwarded-for');
  if (fwd) return fwd.split(',')[0].trim();
  return request.headers.get('x-real-ip') || request.headers.get('x-azure-clientip') || 'unknown';
}

export function bearerToken(request: Request): string {
  const header = request.headers.get('authorization') || '';
  return header.startsWith('Bearer ') ? header.slice(7).trim() : '';
}

export class ApiError extends Error {
  constructor(public status: number, message: string, public headers?: Record<string, string>) {
    super(message);
  }
}

/** Returns the Firebase uid for the request or throws ApiError(401). */
export async function requireUid(request: Request): Promise<string> {
  const token = bearerToken(request);
  if (!token) throw new ApiError(401, 'Sign in required.');
  try {
    return (await verifyIdToken(token)).uid;
  } catch {
    throw new ApiError(401, 'Sign in required.');
  }
}

/** Throws ApiError(429) when `key` exceeded `limit` requests in `windowMs`. */
export function enforceRateLimit(key: string, limit: number, windowMs: number) {
  const result = rateLimit(key, limit, windowMs);
  if (!result.ok) {
    throw new ApiError(429, 'Too many requests. Try again shortly.', {
      'Retry-After': String(result.retryAfterSeconds),
    });
  }
}

export function apiErrorResponse(error: unknown, fallback = 'Request failed.') {
  if (error instanceof ApiError) {
    return NextResponse.json({ error: error.message }, { status: error.status, headers: error.headers });
  }
  return NextResponse.json({ error: fallback }, { status: 500 });
}
