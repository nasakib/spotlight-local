import { NextResponse } from 'next/server';
import { getEventRecommendations } from '@/features/events';
import { ApiError, apiErrorResponse, enforceRateLimit, requireUid } from '@/lib/http/api-guard';
import { createLogger } from '@/lib/logger';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const log = createLogger('events');

export async function POST(request: Request) {
  try {
    // The signed-in user is always the subject — a client-supplied userId is ignored,
    // otherwise anyone could burn LLM + Ticketmaster budget on another user's profile.
    const uid = await requireUid(request);
    enforceRateLimit(`event-recs:${uid}`, 10, 60 * 60_000);

    const body = (await request.json().catch(() => null)) as { location?: unknown } | null;
    const location = typeof body?.location === 'string' ? body.location.trim() : '';
    if (!location || location.length > 200) {
      throw new ApiError(400, 'A valid location is required.');
    }

    const result = await getEventRecommendations(uid, location);
    if (result.error) {
      return NextResponse.json(result, { status: 400 });
    }
    return NextResponse.json(result);
  } catch (error: unknown) {
    if (!(error instanceof ApiError)) log.error('event recommendations failed', error);
    return apiErrorResponse(error, 'Event recommendations are unavailable right now.');
  }
}
