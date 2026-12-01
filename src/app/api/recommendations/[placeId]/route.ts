import { NextResponse } from 'next/server';
import { getRecommendationsByPlaceId } from '@/services/server/firestore';
import { ApiError, apiErrorResponse, clientIp, enforceRateLimit } from '@/lib/http/api-guard';
import { createLogger } from '@/lib/logger';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const log = createLogger('recommendations');

export async function GET(
  request: Request,
  { params }: { params: Promise<{ placeId: string }> }
) {
  try {
    enforceRateLimit(`recommendations:${clientIp(request)}`, 300, 60_000);
    const { placeId } = await params;
    if (!placeId || placeId.length > 200) {
      throw new ApiError(400, 'Missing placeId.');
    }
    log.debug('recommendations lookup', { placeId });
    const recommendations = await getRecommendationsByPlaceId(placeId);
    return NextResponse.json({ recommendations });
  } catch (error: unknown) {
    if (!(error instanceof ApiError)) log.error('recommendations lookup failed', error);
    return apiErrorResponse(error, 'Failed to load recommendations.');
  }
}
