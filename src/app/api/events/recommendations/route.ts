import { NextResponse } from 'next/server';
import { getEventRecommendations } from '@/features/events';

export async function POST(request: Request) {
  try {
    const { userId, location } = await request.json();

    if (typeof userId !== 'string' || !userId.trim()) {
      return NextResponse.json({ error: 'A valid userId is required.' }, { status: 400 });
    }

    if (typeof location !== 'string' || !location.trim()) {
      return NextResponse.json({ error: 'A valid location is required.' }, { status: 400 });
    }

    const result = await getEventRecommendations(userId.trim(), location.trim());

    if (result.error) {
      return NextResponse.json(result, { status: 400 });
    }

    return NextResponse.json(result);
  } catch (error) {
    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : 'An unexpected error occurred while requesting event recommendations.',
      },
      { status: 500 }
    );
  }
}

