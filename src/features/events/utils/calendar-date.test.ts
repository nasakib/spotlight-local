import { describe, expect, it } from 'vitest';

import { resolveCalendarDate } from './calendar-date';

describe('resolveCalendarDate', () => {
  it('parses ISO event timestamps directly', () => {
    const resolved = resolveCalendarDate('2026-05-03T18:30:00.000Z');
    expect(resolved.toISOString()).toBe('2026-05-03T18:30:00.000Z');
  });

  it('parses display-oriented event strings by appending the current year', () => {
    const resolved = resolveCalendarDate('Fri, May 3, 8:00 PM');

    expect(Number.isNaN(resolved.getTime())).toBe(false);
    expect(resolved.getFullYear()).toBe(new Date().getFullYear());
  });

  it('falls back to 7 PM today for unparseable values', () => {
    const resolved = resolveCalendarDate('not-a-real-date');
    expect(resolved.getHours()).toBe(19);
    expect(resolved.getMinutes()).toBe(0);
  });
});
