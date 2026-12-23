export const BACKEND_ORIGIN =
  process.env.BACKEND_ORIGIN ||
  process.env.NEXT_PUBLIC_BACKEND_ORIGIN ||
  'http://localhost:5000';

// Only anonymous, fixed storefront queries may enter the shared data cache.
const publicTtl = new Map([
  ['/products?limit=60&sort=newest', 30],
  ['/products?limit=100', 30],
  ['/categories', 3600],
  ['/offers/active', 30],
  ['/daily-updates', 300],
]);

export async function fetchServerJson<T>(path: string, timeoutMs = 2500): Promise<T | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const normalizedPath = path.startsWith('/') ? path : `/${path}`;
    const ttl = publicTtl.get(normalizedPath) ??
      (/^\/products\?limit=100&page=[1-9]\d*$/.test(normalizedPath) ? 30 : undefined);
    const res = await fetch(`${BACKEND_ORIGIN}/api${normalizedPath}`, {
      ...(ttl ? { next: { revalidate: ttl, tags: ['storefront'] } } : { cache: 'no-store' as const }),
      signal: controller.signal,
    });
    if (!res.ok) {
      if (res.status >= 500 || res.status === 429) console.warn('store.upstream', { status: res.status });
      return null;
    }
    return (await res.json()) as T;
  } catch {
    console.warn('store.upstream', { failure: controller.signal.aborted ? 'timeout' : 'unavailable' });
    return null;
  } finally {
    clearTimeout(timer);
  }
}
