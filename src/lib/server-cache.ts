import { getAdminFirestore } from '@/lib/firebase-server';
import { FieldValue } from 'firebase-admin/firestore';

/**
 * A robust server-side cache powered by Firestore with an in-memory LRU layer.
 * This is meant for serverless functions, Next.js API Routes, and Server Actions
 * to temporarily store frequently accessed data across deployments and containers,
 * completely replacing external Redis services.
 */

const CACHE_COLLECTION = 'server_cache';

// Simple in-memory cache to prevent multiple Firestore reads within the same request lifecycle
const memoryCache = new Map<string, { value: unknown; expiresAtMs: number }>();
const MEMORY_CACHE_LIMIT = 500;

export async function getServerCache<T>(key: string): Promise<T | null> {
  // 1. Check in-memory cache first
  const memHit = memoryCache.get(key);
  if (memHit) {
    if (memHit.expiresAtMs > Date.now()) {
      return memHit.value as T;
    } else {
      memoryCache.delete(key);
    }
  }

  try {
    const db = await getAdminFirestore();
    const doc = await db.collection(CACHE_COLLECTION).doc(key).get();
    
    if (!doc.exists) {
      return null;
    }
    
    const data = doc.data();
    
    // Check expiration if TTL was provided
    if (data?.expiresAt) {
      const expiresAtMs = data.expiresAt.toMillis ? data.expiresAt.toMillis() : new Date(data.expiresAt).getTime();
      if (expiresAtMs < Date.now()) {
        // Asynchronously clean up expired key (fire and forget)
        db.collection(CACHE_COLLECTION).doc(key).delete().catch(() => {});
        memoryCache.delete(key);
        return null;
      }

      // Populate memory cache
      if (memoryCache.size >= MEMORY_CACHE_LIMIT) {
        const firstKey = memoryCache.keys().next().value;
        if (firstKey) memoryCache.delete(firstKey);
      }
      memoryCache.set(key, { value: data.value, expiresAtMs });
    }
    
    return data?.value as T;
  } catch (error) {
    console.warn(`[server-cache] Failed to get key ${key}:`, error);
    return null;
  }
}

export async function setServerCache(key: string, value: unknown, ttlSeconds: number = 86400): Promise<void> {
  const expiresAtMs = Date.now() + ttlSeconds * 1000;
  
  // Update memory cache immediately
  if (memoryCache.size >= MEMORY_CACHE_LIMIT) {
    const firstKey = memoryCache.keys().next().value;
    if (firstKey) memoryCache.delete(firstKey);
  }
  memoryCache.set(key, { value, expiresAtMs });

  try {
    const db = await getAdminFirestore();
    const expiresAt = new Date(expiresAtMs);
    
    await db.collection(CACHE_COLLECTION).doc(key).set({
      value,
      expiresAt,
      updatedAt: FieldValue.serverTimestamp()
    });
  } catch (error) {
    console.warn(`[server-cache] Failed to set key ${key}:`, error);
  }
}

export async function deleteServerCache(key: string): Promise<void> {
  memoryCache.delete(key);
  try {
    const db = await getAdminFirestore();
    await db.collection(CACHE_COLLECTION).doc(key).delete();
  } catch (error) {
    console.warn(`[server-cache] Failed to delete key ${key}:`, error);
  }
}

/**
 * Convenience method to get from cache or generate and store the value if missing.
 */
export async function getOrSetCache<T>(
  key: string, 
  fetcher: () => Promise<T>, 
  ttlSeconds: number = 86400
): Promise<T> {
  const cached = await getServerCache<T>(key);
  if (cached !== null) {
    return cached;
  }
  
  const value = await fetcher();
  // Fire and forget the set operation so we don't block returning the value
  setServerCache(key, value, ttlSeconds).catch(() => {});
  return value;
}
