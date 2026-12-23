const names = new Set(['LCP', 'FCP', 'INP', 'CLS', 'TTFB', 'FID', 'client-error', 'unhandled-rejection', 'render-error']);
const pages = new Set(['home', 'catalog', 'product', 'other']);

export async function POST(request: Request) {
  if (request.headers.get('origin') !== new URL(request.url).origin) return new Response(null, { status: 403 });
  if (Number(request.headers.get('content-length') ?? Infinity) > 256) return new Response(null, { status: 413 });
  const data = await request.json().catch(() => null);
  if (!data || !names.has(data.name) || !pages.has(data.page) ||
      !Number.isFinite(data.value) || data.value < 0 || data.value > 86400000) {
    return new Response(null, { status: 400 });
  }
  const metric = { name: data.name, page: data.page, value: Number(data.value.toFixed(4)) };
  if (metric.name.includes('-')) console.error('store.client', metric);
  else console.info('store.vitals', metric);
  return new Response(null, { status: 204 });
}
