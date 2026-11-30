export type HolidayTheme = 'none' | 'halloween' | 'christmas' | 'valentines' | 'new-years';

export interface HolidayConfig {
  theme: HolidayTheme;
  spriteType: 'jack-o-lantern' | 'snowflake' | 'heart' | 'firework' | null;
  spriteCount: number;
}

export function getCurrentHoliday(date: Date = new Date()): HolidayConfig {
  const month = date.getMonth(); // 0-indexed
  const day = date.getDate();

  // Halloween: Oct 20 - Nov 2
  if ((month === 9 && day >= 20) || (month === 10 && day <= 2)) {
    return { theme: 'halloween', spriteType: 'jack-o-lantern', spriteCount: 15 };
  }

  // Christmas/Winter: Dec 10 - Dec 28
  if (month === 11 && day >= 10 && day <= 28) {
    return { theme: 'christmas', spriteType: 'snowflake', spriteCount: 40 };
  }

  // New Year: Dec 29 - Jan 3
  if ((month === 11 && day >= 29) || (month === 0 && day <= 3)) {
    return { theme: 'new-years', spriteType: 'firework', spriteCount: 8 };
  }

  // Valentine's Day: Feb 10 - Feb 16
  if (month === 1 && day >= 10 && day <= 16) {
    return { theme: 'valentines', spriteType: 'heart', spriteCount: 20 };
  }

  return { theme: 'none', spriteType: null, spriteCount: 0 };
}

