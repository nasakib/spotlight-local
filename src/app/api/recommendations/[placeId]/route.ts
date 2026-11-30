'use server';

import { NextResponse } from 'next/server';
import { getRecommendationsByPlaceId } from '@/services/server/firestore';

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ placeId: string }> }
) {
  const { placeId } = await params;
  console.log('[API] Hit /api/recommendations/[placeId] route with placeId:', placeId);
  try {
    if (!placeId) {
      return NextResponse.json({ error: 'Missing placeId' }, { status: 400 });
    }
    const recommendations = await getRecommendationsByPlaceId(placeId);
    return NextResponse.json({ recommendations });
  } catch (error) {
    console.error('[API] Failed to load recommendations', error);
    return NextResponse.json(
      { error: 'Failed to load recommendations' },
      { status: 500 }
    );
  }
}
