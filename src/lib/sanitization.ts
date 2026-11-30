import sanitize from 'sanitize-html';
import { z } from 'zod';

/** Default sanitize-html options that match the DOMPurify defaults used previously. */
const defaultSanitizeOptions: sanitize.IOptions = {
  allowedTags: sanitize.defaults.allowedTags.concat(['img']),
  allowedAttributes: {
    ...sanitize.defaults.allowedAttributes,
    img: ['src', 'srcset', 'alt', 'title', 'width', 'height', 'loading'],
  },
};

/**
 * Sanitizes HTML strings to prevent XSS attacks.
 * Accepts unknown input, gracefully handling null/undefined values.
 */
export function sanitizeHtml(html: unknown): string {
  if (html === null || html === undefined) {
    return '';
  }

  const value = typeof html === 'string' ? html : String(html);

  try {
    return sanitize(value, defaultSanitizeOptions);
  } catch (error) {
    console.error('[sanitizeHtml] Failed to sanitize value. Returning plain text.', error);
    return value.replace(/[<>]/g, '');
  }
}

/**
 * Trims leading and trailing whitespace from a string.
 * @param str The string to trim.
 * @returns The trimmed string.
 */
export function trimString(str: unknown): string {
  if (typeof str !== 'string') {
    return '';
  }
  return str.trim();
}

/**
 * Validates and sanitizes a string input.
 * This is a basic example; more complex validation should use Zod schemas directly.
 * @param input The string input.
 * @param schema An optional Zod schema for further validation.
 * @returns The validated and sanitized string, or throws an error if validation fails.
 */
export function validateAndSanitizeString(input: unknown, schema?: z.ZodString): string {
  if (typeof input !== 'string') {
    throw new Error('Input must be a string.');
  }

  const trimmed = trimString(input);

  if (schema) {
    schema.parse(trimmed); // Throws if validation fails
  }

  try {
    return sanitize(trimmed, {
      allowedTags: [],
      allowedAttributes: {},
    });
  } catch (error) {
    console.error('[validateAndSanitizeString] Sanitization failed. Returning trimmed value.', error);
    return trimmed;
  }
}

export type SanitizationResult = {
  original: string;
  sanitized: string;
  wasModified: boolean;
};

/**
 * Sanitizes a value and returns metadata describing the operation.
 */
export function sanitizeWithMetadata(input: unknown, schema?: z.ZodString): SanitizationResult {
  const original = typeof input === 'string' ? input : input == null ? '' : String(input);
  const sanitized = validateAndSanitizeString(original, schema);
  return {
    original,
    sanitized,
    wasModified: original !== sanitized,
  };
}

// Example of a more specific schema for a user name
export const userNameSchema = z.string()
  .min(2, "Name must be at least 2 characters long.")
  .max(50, "Name cannot exceed 50 characters.")
  .regex(/^[a-zA-Z\s.'-]+$/, "Name contains invalid characters.");

// Example of a schema for a bio that allows some HTML but sanitizes it
export const bioSchema = z.string()
  .max(500, "Bio cannot exceed 500 characters.")
  .transform((val) => sanitizeHtml(trimString(val))); // Trim then sanitize to keep safe inline HTML

