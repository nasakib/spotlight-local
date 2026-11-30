/**
 * Validates a redirect target so it can only point back to this site.
 *
 * Accepts:
 *   - Relative paths starting with `/` (but not `//` which would be protocol-relative).
 *
 * Rejects:
 *   - Absolute URLs (`https://evil.com/...`)
 *   - Protocol-relative URLs (`//evil.com/...`)
 *   - URLs containing newlines or control chars
 *   - Empty / non-string input
 *
 * @param raw the candidate redirect (typically `searchParams.get('redirect')`)
 * @param fallback the path to use if `raw` is missing or unsafe
 */
export function getSafeRedirect(raw: string | null | undefined, fallback: string): string {
  if (!raw || typeof raw !== 'string') return fallback;
  // Disallow control chars and whitespace (CRLF injection, tab tricks).
  if (/[\s\u0000-\u001F\u007F]/.test(raw)) return fallback;
  // Must start with a single forward slash and must not be protocol-relative `//`.
  if (!raw.startsWith('/') || raw.startsWith('//')) return fallback;
  // Disallow `/\anything` (Windows-style path that some browsers normalize to `//`).
  if (raw.startsWith('/\\')) return fallback;
  return raw;
}

