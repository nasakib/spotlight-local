const GUEST_EXCLUDED_PATHS = new Set(['/', '/signin', '/signup', '/get-started']);

export function isGuestEligiblePath(pathname: string | null): boolean {
  if (!pathname) return false;
  return !GUEST_EXCLUDED_PATHS.has(pathname);
}
