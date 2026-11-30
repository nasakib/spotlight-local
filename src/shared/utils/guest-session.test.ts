import { describe, expect, it } from 'vitest';

import { isGuestEligiblePath } from './guest-session';

describe('isGuestEligiblePath', () => {
  it('disables guest bootstrap on auth and onboarding surfaces', () => {
    expect(isGuestEligiblePath('/')).toBe(false);
    expect(isGuestEligiblePath('/signin')).toBe(false);
    expect(isGuestEligiblePath('/signup')).toBe(false);
    expect(isGuestEligiblePath('/get-started')).toBe(false);
  });

  it('allows guest bootstrap on browse surfaces', () => {
    expect(isGuestEligiblePath('/pulse')).toBe(true);
    expect(isGuestEligiblePath('/events')).toBe(true);
    expect(isGuestEligiblePath('/search')).toBe(true);
  });
});
