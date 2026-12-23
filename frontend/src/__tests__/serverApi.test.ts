import { afterEach, expect, it, vi } from 'vitest';
import { fetchServerJson } from '@/lib/serverApi';

afterEach(() => { vi.unstubAllGlobals(); });

it.each([
  ['/categories', 3600],
  ['/products?limit=60&sort=newest', 30],
  ['/products?limit=100', 30],
  ['/offers/active', 30],
  ['/daily-updates', 300],
] as const)('caches the anonymous request %s', async (path, revalidate) => {
  const fetcher = vi.fn().mockResolvedValue(Response.json({ ok: true }));
  vi.stubGlobal('fetch', fetcher);
  expect(await fetchServerJson(path)).toEqual({ ok: true });
  expect(fetcher.mock.calls[0][1]).toMatchObject({ next: { revalidate } });
});

it.each(['/cart', '/auth/me', '/orders', '/products?personal=true'])(
  'leaves %s uncached and handles backend errors', async (path) => {
    const fetcher = vi.fn().mockResolvedValue({ ok: false, status: 503 });
    vi.stubGlobal('fetch', fetcher);
    expect(await fetchServerJson(path)).toBeNull();
    expect(fetcher.mock.calls[0][1]).toMatchObject({ cache: 'no-store' });
  }
);
