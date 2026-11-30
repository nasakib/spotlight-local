/**
 * Transforms raw server errors into actionable, user-friendly messages.
 * Used by all server action files to produce consistent consumer pulseback.
 */
export function friendlyError(error: unknown, fallback: string): string {
  if (!(error instanceof Error)) return fallback;

  const msg = error.message.toLowerCase();

  // Authentication / Authorization
  if (msg.includes('not authenticated') || msg.includes('unauthenticated')) {
    return 'You need to sign in to do this. Please sign in and try again.';
  }
  if (msg.includes('permission') || msg.includes('forbidden') || msg.includes('unauthorized')) {
    return 'You don\u2019t have permission to perform this action.';
  }

  // Rate limiting
  if (msg.includes('rate limit') || msg.includes('too many') || msg.includes('quota')) {
    return 'You\u2019re doing this too quickly. Please wait a moment and try again.';
  }

  // Validation
  if (msg.includes('too long') || msg.includes('exceeds') || msg.includes('maximum')) {
    return 'Your content is too long. Please shorten it and try again.';
  }
  if (msg.includes('too short') || msg.includes('empty') || msg.includes('required')) {
    return 'Some required information is missing. Please fill in all fields.';
  }
  if (msg.includes('invalid') || msg.includes('malformed')) {
    return 'Some of the information you entered is invalid. Please check and try again.';
  }

  // Not found
  if (msg.includes('not found') || msg.includes('does not exist')) {
    return 'The item you\u2019re looking for could not be found. It may have been deleted.';
  }

  // Network / Transient
  if (msg.includes('network') || msg.includes('timeout') || msg.includes('unavailable') || msg.includes('deadline')) {
    return 'A network error occurred. Check your connection and try again.';
  }

  // Firestore-specific
  if (msg.includes('already exists') || msg.includes('duplicate')) {
    return 'This item already exists. Try refreshing the page.';
  }

  // Fall back to the original message if it\u2019s reasonably short and descriptive
  if (error.message.length < 200 && !msg.includes('internal')) {
    return error.message;
  }

  return fallback;
}

