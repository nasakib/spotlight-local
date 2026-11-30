import { clsx, type ClassValue } from "clsx"
import { twMerge } from "tailwind-merge"

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

/**
 * Sanitizes a string for safe injection into an AI prompt.
 * It removes excessive whitespace and newlines.
 * @param text The text to sanitize.
 * @returns The sanitized text.
 */
export function sanitizeForAI(text: string): string {
  if (!text) {
    return '';
  }
  // Replace multiple newlines with a single one, and trim whitespace.
  return text.replace(/(\r\n|\n|\r){2,}/g, '\n').trim();
}

