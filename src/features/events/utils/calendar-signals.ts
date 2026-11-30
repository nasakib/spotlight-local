import type { CalendarEntry } from '@/features/calendar/types';
import type { TribeEvent } from '@/lib/types';

import { resolveCalendarDate } from './calendar-date';

const EVENT_MATCH_WINDOW_MS = 12 * 60 * 60 * 1000;

export interface EventCalendarSignal {
  isOnOwnCalendar: boolean;
  buddyCount: number;
  buddyNames: string[];
}

function normalizeEventText(value?: string): string {
  return (value || '')
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function toTimestamp(value?: string): number | null {
  if (!value) {
    return null;
  }

  const directTimestamp = Date.parse(value);
  if (!Number.isNaN(directTimestamp)) {
    return directTimestamp;
  }

  const resolved = resolveCalendarDate(value);
  const resolvedTimestamp = resolved.getTime();
  return Number.isNaN(resolvedTimestamp) ? null : resolvedTimestamp;
}

function isSameEvent(entry: CalendarEntry, event: TribeEvent): boolean {
  if (entry.source !== 'custom_event') {
    return false;
  }

  if (entry.linkedEventId && entry.linkedEventId === event.id) {
    return true;
  }

  const normalizedEntryTitle = normalizeEventText(entry.title);
  const normalizedEventTitle = normalizeEventText(event.title);
  if (!normalizedEntryTitle || normalizedEntryTitle !== normalizedEventTitle) {
    return false;
  }

  const entryTimestamp = toTimestamp(entry.date);
  const eventTimestamp = toTimestamp(event.date);
  if (entryTimestamp !== null && eventTimestamp !== null) {
    const delta = Math.abs(entryTimestamp - eventTimestamp);
    if (delta > EVENT_MATCH_WINDOW_MS) {
      return false;
    }
  }

  const normalizedEntryVenue = normalizeEventText(entry.venue || entry.location);
  const normalizedEventVenue = normalizeEventText(event.venue || event.location);
  if (normalizedEntryVenue && normalizedEventVenue) {
    return normalizedEntryVenue === normalizedEventVenue;
  }

  return true;
}

export function getEventCalendarSignal(
  event: TribeEvent,
  entries: CalendarEntry[],
  userId?: string | null,
): EventCalendarSignal {
  const buddyNames = new Set<string>();
  let isOnOwnCalendar = false;

  entries.forEach((entry) => {
    if (!isSameEvent(entry, event)) {
      return;
    }

    const isBuddyEntry = !!entry.ownerId && entry.ownerId !== userId;
    if (isBuddyEntry) {
      if (entry.ownerName) {
        buddyNames.add(entry.ownerName);
      }
      return;
    }

    isOnOwnCalendar = true;
  });

  return {
    isOnOwnCalendar,
    buddyCount: buddyNames.size,
    buddyNames: Array.from(buddyNames),
  };
}
