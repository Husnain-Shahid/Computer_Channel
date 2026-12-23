import { loadCatalog } from '@/lib/loadCatalog';

export async function GET(request: Request) {
  const data = await loadCatalog(new URL(request.url).searchParams, 15000);
  return Response.json(data, { status: data ? 200 : 503, headers: { 'Cache-Control': 'no-store' } });
}
