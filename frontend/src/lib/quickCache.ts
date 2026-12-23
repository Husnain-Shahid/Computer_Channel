// Lightweight module-level stale-while-revalidate cache so client-side route switches
// render immediately in 0ms instead of waiting on MongoDB Atlas round-trips on every mount.

interface CacheEntry<T> {
  data: T;
  updatedAt: number;
}

const memoryCache = new Map<string, CacheEntry<unknown>>();

export function getCached<T>(key: string): T | undefined {
  const entry = memoryCache.get(key);
  return entry ? (entry.data as T) : undefined;
}

export function isCacheFresh(key: string, maxAgeMs = 30_000): boolean {
  const entry = memoryCache.get(key);
  if (!entry) return false;
  return Date.now() - entry.updatedAt < maxAgeMs;
}

export function setCached<T>(key: string, data: T): T {
  memoryCache.set(key, { data, updatedAt: Date.now() });
  return data;
}

export function invalidateCache(prefix?: string): void {
  if (!prefix) {
    memoryCache.clear();
    return;
  }
  for (const k of memoryCache.keys()) {
    if (k.startsWith(prefix)) {
      memoryCache.delete(k);
    }
  }
}
