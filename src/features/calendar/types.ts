// ============================================================================
// TYPES
// ============================================================================

export interface CalendarActivity {
  time: string;
  description: string;
  establishment?: string;
}

export interface CalendarEntry {
  id: string;
  title: string;
  description: string;
  date: string;       // ISO string
  endDate?: string;    // ISO string (optional)
  location?: string;
  venue?: string;
  type: 'event' | 'plan' | 'activity';
  source: 'tribe_event' | 'daily_plan' | 'saved_plan' | 'public_plan' | 'custom_event';
  sourceId?: string;
  isPrivate?: boolean;
  visibility: 'public' | 'private';
  ownerName?: string;
  ownerPhoto?: string;
  ownerId?: string;
  ticketUrl?: string;
  linkedEventId?: string;
  activities?: CalendarActivity[];
}

export interface CalendarBuddy {
  buddyId: string;
  buddyName: string;
  buddyPhoto: string;
  status: 'pending' | 'accepted';
  createdAt: string;
}

export interface CustomEvent {
  id: string;
  title: string;
  description: string;
  date: string;
  endDate?: string;
  location?: string;
  venue?: string;
  ticketUrl?: string;
  visibility: 'public' | 'private';
  linkedEventId?: string;
  createdAt: string;
}

// ============================================================================
// iCAL GENERATION — Full-day schedule with individual time slots
// ============================================================================

export function generateICalString(entries: CalendarEntry[]): string {
  const lines: string[] = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Spotlight Local//Calendar//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'X-WR-CALNAME:Spotlight Local Calendar',
  ];

  for (const entry of entries) {
    const entryDate = new Date(entry.date);

    // If the entry has activities with time slots, explode each into its own VEVENT
    if (entry.activities && entry.activities.length > 0) {
      // All-day summary event
      const dayStart = new Date(entryDate);
      dayStart.setHours(0, 0, 0, 0);
      const dayEnd = new Date(dayStart);
      dayEnd.setDate(dayEnd.getDate() + 1);

      const summaryDesc = entry.activities
        .map(a => `${a.time}: ${a.description}${a.establishment ? ' @ ' + a.establishment : ''}`)
        .join('\\n');

      lines.push('BEGIN:VEVENT');
      lines.push(`UID:${entry.id}-summary@spotlight`);
      lines.push(`DTSTART;VALUE=DATE:${formatICalDateOnly(dayStart)}`);
      lines.push(`DTEND;VALUE=DATE:${formatICalDateOnly(dayEnd)}`);
      lines.push(`SUMMARY:${escapeICalText('\u{1F4CB} ' + entry.title + ' (Full Day)')}`);
      lines.push(`DESCRIPTION:${escapeICalText(summaryDesc)}`);
      if (entry.venue || entry.location) {
        lines.push(`LOCATION:${escapeICalText([entry.venue, entry.location].filter(Boolean).join(', '))}`);
      }
      lines.push('END:VEVENT');

      // Individual activity events with real time slots
      for (let i = 0; i < entry.activities.length; i++) {
        const activity = entry.activities[i];
        const actStart = parseActivityTime(activity.time, entryDate);
        // End = next activity's start, or +1 hour if last activity
        const actEnd = (i + 1 < entry.activities.length)
          ? parseActivityTime(entry.activities[i + 1].time, entryDate)
          : new Date(actStart.getTime() + 60 * 60 * 1000);
        // Guard against bad parsing (end <= start)
        const safeEnd = actEnd.getTime() > actStart.getTime()
          ? actEnd
          : new Date(actStart.getTime() + 60 * 60 * 1000);

        const actTitle = activity.establishment
          ? `${activity.description} @ ${activity.establishment}`
          : activity.description;

        lines.push('BEGIN:VEVENT');
        lines.push(`UID:${entry.id}-act-${i}@spotlight`);
        lines.push(`DTSTART:${formatICalDate(actStart)}`);
        lines.push(`DTEND:${formatICalDate(safeEnd)}`);
        lines.push(`SUMMARY:${escapeICalText(actTitle)}`);
        lines.push(`DESCRIPTION:${escapeICalText('Part of: ' + entry.title)}`);
        if (activity.establishment) {
          lines.push(`LOCATION:${escapeICalText(activity.establishment)}`);
        } else if (entry.venue || entry.location) {
          lines.push(`LOCATION:${escapeICalText([entry.venue, entry.location].filter(Boolean).join(', '))}`);
        }
        lines.push('END:VEVENT');
      }
    } else {
      // Simple event with no activities — single VEVENT
      const dtStart = formatICalDate(entryDate);
      const dtEnd = entry.endDate
        ? formatICalDate(new Date(entry.endDate))
        : formatICalDate(new Date(entryDate.getTime() + 60 * 60 * 1000));

      lines.push('BEGIN:VEVENT');
      lines.push(`UID:${entry.id}@spotlight`);
      lines.push(`DTSTART:${dtStart}`);
      lines.push(`DTEND:${dtEnd}`);
      lines.push(`SUMMARY:${escapeICalText(entry.title)}`);
      if (entry.description) {
        lines.push(`DESCRIPTION:${escapeICalText(entry.description)}`);
      }
      if (entry.venue || entry.location) {
        lines.push(`LOCATION:${escapeICalText([entry.venue, entry.location].filter(Boolean).join(', '))}`);
      }
      lines.push('END:VEVENT');
    }
  }

  lines.push('END:VCALENDAR');
  return lines.join('\r\n');
}

// ============================================================================
// TIME PARSING
// ============================================================================

/**
 * Parses a human-readable time string ("9:00 AM", "14:30", "10 AM")
 * and anchors it to the given base date. Falls back to 9:00 AM.
 */
function parseActivityTime(timeStr: string, baseDate: Date): Date {
  const result = new Date(baseDate);
  result.setSeconds(0, 0);

  if (!timeStr || timeStr.trim() === '') {
    result.setHours(9, 0, 0, 0);
    return result;
  }

  const cleaned = timeStr.trim().toUpperCase();

  // 12-hour: "9:00 AM", "10:30 PM", "9 AM"
  const match12 = cleaned.match(/^(\d{1,2})(?::(\d{2}))?\s*(AM|PM)$/);
  if (match12) {
    let hours = parseInt(match12[1], 10);
    const minutes = match12[2] ? parseInt(match12[2], 10) : 0;
    const period = match12[3];
    if (period === 'PM' && hours !== 12) hours += 12;
    if (period === 'AM' && hours === 12) hours = 0;
    result.setHours(hours, minutes, 0, 0);
    return result;
  }

  // 24-hour: "14:30", "09:00"
  const match24 = cleaned.match(/^(\d{1,2}):(\d{2})$/);
  if (match24) {
    result.setHours(parseInt(match24[1], 10), parseInt(match24[2], 10), 0, 0);
    return result;
  }

  // Fallback
  result.setHours(9, 0, 0, 0);
  return result;
}

// ============================================================================
// HELPERS
// ============================================================================

function formatICalDate(date: Date): string {
  return date.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
}

function formatICalDateOnly(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}${m}${d}`;
}

function escapeICalText(text: string): string {
  return text.replace(/[\\;,\n]/g, (match) => {
    if (match === '\n') return '\\n';
    return `\\${match}`;
  });
}

// ============================================================================
// GOOGLE CALENDAR LINK — Full-day with all activity details
// ============================================================================

export function generateGoogleCalendarUrl(entry: CalendarEntry): string {
  const start = new Date(entry.date);

  let details = entry.description || '';
  let end: Date;

  if (entry.activities && entry.activities.length > 0) {
    // Build full itinerary description
    details = entry.activities
      .map(a => `${a.time}: ${a.description}${a.establishment ? ' @ ' + a.establishment : ''}`)
      .join('\n');
    // Span the full day: earliest activity to latest activity + 1hr
    const firstTime = parseActivityTime(entry.activities[0].time, start);
    const lastTime = parseActivityTime(entry.activities[entry.activities.length - 1].time, start);
    end = new Date(lastTime.getTime() + 60 * 60 * 1000);
    // Use earliest activity as real start
    start.setHours(firstTime.getHours(), firstTime.getMinutes(), 0, 0);
  } else {
    end = entry.endDate
      ? new Date(entry.endDate)
      : new Date(start.getTime() + 60 * 60 * 1000);
  }

  const params = new URLSearchParams({
    action: 'TEMPLATE',
    text: entry.title,
    dates: `${formatGCalDate(start)}/${formatGCalDate(end)}`,
    details,
    location: [entry.venue, entry.location].filter(Boolean).join(', '),
  });

  return `https://calendar.google.com/calendar/render?${params.toString()}`;
}

function formatGCalDate(date: Date): string {
  return date.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
}

// ============================================================================
// OUTLOOK / MICROSOFT CALENDAR LINK — Full-day with all activity details
// ============================================================================

export function generateOutlookCalendarUrl(entry: CalendarEntry): string {
  const start = new Date(entry.date);

  let body = entry.description || '';
  let end: Date;

  if (entry.activities && entry.activities.length > 0) {
    body = entry.activities
      .map(a => `${a.time}: ${a.description}${a.establishment ? ' @ ' + a.establishment : ''}`)
      .join('\n');
    const firstTime = parseActivityTime(entry.activities[0].time, start);
    const lastTime = parseActivityTime(entry.activities[entry.activities.length - 1].time, start);
    end = new Date(lastTime.getTime() + 60 * 60 * 1000);
    start.setHours(firstTime.getHours(), firstTime.getMinutes(), 0, 0);
  } else {
    end = entry.endDate
      ? new Date(entry.endDate)
      : new Date(start.getTime() + 60 * 60 * 1000);
  }

  const params = new URLSearchParams({
    rru: 'addevent',
    subject: entry.title,
    startdt: start.toISOString(),
    enddt: end.toISOString(),
    body,
    location: [entry.venue, entry.location].filter(Boolean).join(', '),
    path: '/calendar/action/compose',
  });

  return `https://outlook.live.com/calendar/0/action/compose?${params.toString()}`;
}

