import { afterEach, expect, it, vi } from 'vitest';
import { revalidateTag } from 'next/cache';
import { POST } from '@/app/store-cache/route';
vi.mock('next/cache', () => ({ revalidateTag: vi.fn() }));
afterEach(() => { vi.unstubAllGlobals(); vi.clearAllMocks(); });
it.each([['customer', 403], ['admin', 204]] as const)('checks %s before purging public data', async (role, status) => {
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(Response.json({ user: { role } })));
  const result = await POST(new Request('https://test.invalid', { headers: { authorization: 'Bearer test' } }));
  expect(result.status).toBe(status);
  expect(revalidateTag).toHaveBeenCalledTimes(role === 'admin' ? 1 : 0);
});
it('rejects anonymous invalidation', async () => {
  expect((await POST(new Request('https://test.invalid'))).status).toBe(401);
  expect(revalidateTag).not.toHaveBeenCalled();
});
