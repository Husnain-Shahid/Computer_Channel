import { expect, it, vi } from 'vitest';
import { POST } from '@/app/store-metrics/route';

function send(name: string, origin = 'https://example.org') {
  const body = JSON.stringify({ name, value: 123, page: 'home', search: 'ignored' });
  return POST(new Request('https://example.org/store-metrics', {
    method: 'POST', body, headers: { origin, 'content-length': String(body.length) },
  }));
}

it('rejects other origins and arbitrary log messages', async () => {
  expect((await send('CLS', 'https://example.net')).status).toBe(403);
  expect((await send('untrusted text')).status).toBe(400);
});
it('records only bounded metric fields', async () => {
  const info = vi.spyOn(console, 'info').mockImplementation(() => {});
  try {
    expect((await send('LCP')).status).toBe(204);
    expect(info).toHaveBeenCalledWith('store.vitals', { name: 'LCP', page: 'home', value: 123 });
  } finally { info.mockRestore(); }
});
