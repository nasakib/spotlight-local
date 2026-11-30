import { describe, expect, it } from 'vitest';

import type { CalendarEntry } from '@/features/calendar/types';
import type { TribeEvent } from '@/lib/types';

import { getEventCalendarSignal } from './calendar-signals';

const sampleEvent: TribeEvent = {
  id: 'event-1',
  title: 'Downtown Jazz Night',
  description: 'Live sets and late-night food.',
  category: 'Music',
  date: '2026-05-03T20:00:00.000Z',
  venue: 'River Hall',
  location: 'Downtown',
  isFeatured: false,
  createdAt: '2026-05-01T00:00:00.000Z',
};

function makeEntry(overrides: Partial<CalendarEntry>): CalendarEntry {
  return {
    id: 'entry-1',
    title: sampleEvent.title,
    description: sampleEvent.description,
    date: sampleEvent.date,
    venue: sampleEvent.venue,
    location: sampleEvent.location,
    type: 'event',
    source: 'custom_event',
    visibility: 'private',
    ...overrides,
  };
}

describe('getEventCalendarSignal', () => {
  it('uses linked event ids for exact own-calendar matches', () => {
    const signal = getEventCalendarSignal(
      sampleEvent,
      [makeEntry({ linkedEventId: sampleEvent.id })],
      'user-1',
    );

    expect(signal.isOnOwnCalendar).toBe(true);
    expect(signal.buddyCount).toBe(0);
  });

  it('falls back to legacy title date venue matching for older saved events', () => {
    const signal = getEventCalendarSignal(
      sampleEvent,
      [makeEntry({ linkedEventId: undefined })],
      'user-1',
    );

    expect(signal.isOnOwnCalendar).toBe(true);
  });

  it('counts buddy saves without treating global event pulse entries as calendar saves', () => {
    const signal = getEventCalendarSignal(
      sampleEvent,
      [
        makeEntry({
          id: 'tribe-event',
          source: 'tribe_event',
          sourceId: sampleEvent.id,
          visibility: 'public',
        }),
        makeEntry({
          id: 'buddy-save',
          ownerId: 'buddy-1',
          ownerName: 'Alex',
          ownerPhoto: '',
          visibility: 'public',
          linkedEventId: sampleEvent.id,
        }),
      ],
      'user-1',
    );

    expect(signal.isOnOwnCalendar).toBe(false);
    expect(signal.buddyCount).toBe(1);
    expect(signal.buddyNames).toEqual(['Alex']);
  });
});
