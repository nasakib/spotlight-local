'use client';

interface CacheEntry<T> {
  data: T;
  expiry: number;
}

const memoryCache = new Map<string, CacheEntry<unknown>>();
const pendingPromises = new Map<string, Promise<unknown>>();
const CACHE_TTL_MS = 5 * 60 * 1000; // 5 mins

export async function withClientCache<T>(
  key: string,
  fetcher: () => Promise<T>,
  ttlMs = CACHE_TTL_MS
): Promise<T> {
  // 1. Check memory cache
  const cached = memoryCache.get(key);
  if (cached && Date.now() < cached.expiry) {
    return cached.data as T;
  }

  // 2. Check local storage if not in memory
  if (typeof window !== 'undefined') {
    try {
      const stored = localStorage.getItem(`sl_cache_${key}`);
      if (stored) {
        const parsed = JSON.parse(stored);
        if (Date.now() < parsed.expiry) {
          memoryCache.set(key, parsed);
          // Kick off a background revalidation without waiting
          revalidateCache(key, fetcher, ttlMs);
          return parsed.data as T;
        } else {
          localStorage.removeItem(`sl_cache_${key}`);
        }
      }
    } catch {
      // ignore
    }
  }

  // 3. Check if already fetching
  if (pendingPromises.has(key)) {
    return pendingPromises.get(key) as Promise<T>;
  }

  // 4. Fetch and cache
  const promise = fetcher().then(data => {
    memoryCache.set(key, { data, expiry: Date.now() + ttlMs });
    
    // Optional: save to localStorage for persistence across reloads (best effort)
    if (typeof window !== 'undefined') {
      try {
        localStorage.setItem(`sl_cache_${key}`, JSON.stringify({ data, expiry: Date.now() + ttlMs }));
      } catch {
        // ignore
      }
    }

    pendingPromises.delete(key);
    return data;
  }).catch(err => {
    pendingPromises.delete(key);
    throw err;
  });

  pendingPromises.set(key, promise);
  return promise;
}

function revalidateCache<T>(key: string, fetcher: () => Promise<T>, ttlMs: number) {
  if (pendingPromises.has(key)) return;
  
  const promise = fetcher().then(data => {
    memoryCache.set(key, { data, expiry: Date.now() + ttlMs });
    if (typeof window !== 'undefined') {
      try {
        localStorage.setItem(`sl_cache_${key}`, JSON.stringify({ data, expiry: Date.now() + ttlMs }));
      } catch {
        // ignore
      }
    }
    pendingPromises.delete(key);
    return data;
  }).catch(() => {
    pendingPromises.delete(key);
  });
  pendingPromises.set(key, promise);
}

export function prefetchWithClientCache<T>(
  key: string,
  fetcher: () => Promise<T>,
  ttlMs = CACHE_TTL_MS
) {
  // Check memory cache
  const cached = memoryCache.get(key);
  if (cached && Date.now() < cached.expiry) {
    return;
  }
  
  // Fire and forget
  withClientCache(key, fetcher, ttlMs).catch(() => {});
}

export function hydrateCacheFromStorage(keys: string[]) {
  if (typeof window === 'undefined') return;
  for (const key of keys) {
    try {
      const stored = localStorage.getItem(`sl_cache_${key}`);
      if (stored) {
        const parsed = JSON.parse(stored);
        if (Date.now() < parsed.expiry) {
          memoryCache.set(key, parsed);
        } else {
          localStorage.removeItem(`sl_cache_${key}`);
        }
      }
    } catch {
      // ignore
    }
  }
}

export function clearClientCache(keyPrefix?: string) {
  if (keyPrefix) {
    for (const key of memoryCache.keys()) {
      if (key.startsWith(keyPrefix)) memoryCache.delete(key);
    }
    if (typeof window !== 'undefined') {
      for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i);
        if (key && key.startsWith(`sl_cache_${keyPrefix}`)) {
          localStorage.removeItem(key);
        }
      }
    }
  } else {
    memoryCache.clear();
    pendingPromises.clear();
  }
}

