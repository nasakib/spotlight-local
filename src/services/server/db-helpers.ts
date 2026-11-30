import { Timestamp, DocumentReference } from 'firebase-admin/firestore';

// =================================================================
// TIMESTAMP HELPERS
// =================================================================

/**
 * Serializes a Firestore Timestamp, Date, or string to an ISO 8601 string.
 * Returns null for unrecognised types.
 */
export const serializeTimestamp = (value: unknown): string | null => {
  if (value instanceof Timestamp) return value.toDate().toISOString();
  if (value instanceof Date) return value.toISOString();
  if (typeof value === 'string') return value;
  return null;
};

/**
 * Deep-serializes all Firestore-specific types (Timestamps, DocumentReferences)
 * in a document snapshot to plain JSON-safe values.
 */
export const serializeFirestoreValue = (value: unknown): unknown => {
  if (value instanceof Timestamp) {
    return value.toDate().toISOString();
  }
  if (value instanceof DocumentReference) {
    return value.path;
  }
  if (Array.isArray(value)) {
    return value.map(serializeFirestoreValue);
  }
  if (value && typeof value === 'object') {
    return Object.entries(value as Record<string, unknown>).reduce(
      (acc, [key, val]) => {
        acc[key] = serializeFirestoreValue(val);
        return acc;
      },
      {} as Record<string, unknown>
    );
  }
  return value;
};

// =================================================================
// BATCH / CHUNKING HELPERS
// =================================================================

/** Firestore `in` queries support a maximum of 30 items. */
const FIRESTORE_IN_LIMIT = 30;

/**
 * Splits an array into chunks of `size` elements.
 */
export function chunkArray<T>(items: T[], size: number = FIRESTORE_IN_LIMIT): T[][] {
  const chunks: T[][] = [];
  for (let i = 0; i < items.length; i += size) {
    chunks.push(items.slice(i, i + size));
  }
  return chunks;
}

// =================================================================
// NUMERIC ID HELPER
// =================================================================

/**
 * Simple deterministic hash of a Firestore doc ID to a numeric ID.
 * Uses djb2 algorithm to produce a consistent positive integer.
 */
export function hashToNumericId(str: string): number {
  let hash = 5381;
  for (let i = 0; i < str.length; i++) {
    hash = ((hash << 5) + hash + str.charCodeAt(i)) | 0;
  }
  return Math.abs(hash);
}

