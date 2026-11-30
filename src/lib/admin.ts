/**
 * Admin configuration for Spotlight Local.
 * Admin users have CRUD access to all posts regardless of ownership.
 */

// Admin usernames (Firestore `username` field). Case-insensitive.
export const ADMIN_USERNAMES = ['nsakib', 'n sakib'];

/**
 * Checks if a username belongs to an admin.
 */
export function isAdminUsername(username?: string | null): boolean {
  if (!username) return false;
  return ADMIN_USERNAMES.includes(username.toLowerCase().trim());
}

