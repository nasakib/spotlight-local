
interface CacheEntry<T> {
  data: T;
  expiry: number;
}

const cache = new Map<string, CacheEntry<unknown>>();
const pendingPromises = new Map<string, Promise<unknown>>();

const CACHE_TTL_MS = 10 * 60 * 1000; // 10 minutes
const CACHE_MAX_KEYS = 500;

function touchCacheKey(key: string, entry: CacheEntry<unknown>) {
  cache.delete(key);
  cache.set(key, entry);
}

function evictExpiredEntries() {
  const now = Date.now();

  for (const [key, entry] of cache.entries()) {
    if (now > entry.expiry) {
      cache.delete(key);
    }
  }
}

function evictLeastRecentlyUsedEntries(maxKeys: number = CACHE_MAX_KEYS) {
  evictExpiredEntries();

  while (cache.size > maxKeys) {
    const lruKey = cache.keys().next().value;
    if (!lruKey) {
      break;
    }

    cache.delete(lruKey);
  }
}

/**
 * Sets a value in the in-memory cache.
 * @param key The cache key.
 * @param value The value to store.
 * @param ttl The time-to-live for the cache entry in milliseconds.
 */
export function setInCache<T>(key: string, value: T, ttl: number = CACHE_TTL_MS): void {
  const expiry = Date.now() + ttl;
  touchCacheKey(key, { data: value, expiry });
  evictLeastRecentlyUsedEntries();
}

/**
 * Gets a value from the in-memory cache.
 * Returns null if the key is not found or the entry has expired.
 * @param key The cache key.
 * @returns The cached value or null.
 */
export function getFromCache<T>(key: string): T | null {
  const entry = cache.get(key);
  if (!entry) {
    return null;
  }

  if (Date.now() > entry.expiry) {
    cache.delete(key);
    return null;
  }

  touchCacheKey(key, entry);
  return entry.data as T;
}

/**
 * Clears the entire cache.
 */
export function clearCache(): void {
  cache.clear();
  pendingPromises.clear();
}

/**
 * A generic in-memory cache wrapper to store results and avoid redundant processing.
 * Implements Promise coalescing to prevent cache stampedes (race conditions).
 */
export async function withCache<T>(
  key: string,
  ttlMs: number,
  fn: () => Promise<T>
): Promise<T> {
  const cached = getFromCache<T>(key);
  if (cached !== null) {
    return cached;
  }

  // Check if there is already a pending promise for this key
  if (pendingPromises.has(key)) {
    return pendingPromises.get(key) as Promise<T>;
  }

  // Create a new promise and store it in pendingPromises
  const promise = fn().then((value) => {
    setInCache(key, value, ttlMs);
    pendingPromises.delete(key);
    return value;
  }).catch((error) => {
    pendingPromises.delete(key);
    throw error;
  });

  pendingPromises.set(key, promise);
  return promise;
}

