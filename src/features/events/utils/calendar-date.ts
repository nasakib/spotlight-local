import { isValid, parse } from 'date-fns';

const DISPLAY_DATE_FORMATS = [
  'EEE, MMM d, h:mm a',
  'EEE, MMM d, hh:mm a',
  'EEEE, MMMM d, h:mm a',
  'EEEE, MMM d, h:mm a',
  'MMMM d, h:mm a',
  'MMM d, h:mm a',
] as const;

export function resolveCalendarDate(dateValue: string): Date {
  const normalizedValue = dateValue.trim();
  const direct = new Date(normalizedValue);
  if (/\d{4}/.test(normalizedValue) && isValid(direct)) {
    return direct;
  }

  const currentYear = new Date().getFullYear();
  for (const dateFormat of DISPLAY_DATE_FORMATS) {
    const parsed = parse(`${normalizedValue}, ${currentYear}`, `${dateFormat}, yyyy`, new Date());
    if (isValid(parsed)) {
      return parsed;
    }
  }

  const fallback = new Date();
  fallback.setHours(19, 0, 0, 0);
  return fallback;
}
