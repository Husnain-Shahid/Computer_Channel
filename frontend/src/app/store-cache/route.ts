import { revalidateTag } from 'next/cache';
import { BACKEND_ORIGIN } from '@/lib/serverApi';

export async function POST(request: Request) {
  const authorization = request.headers.get('authorization');
  if (!authorization?.startsWith('Bearer ')) return new Response(null, { status: 401 });

  try {
    const res = await fetch(BACKEND_ORIGIN + '/api/auth/me', {
      headers: { authorization },
      signal: AbortSignal.timeout(4000),
      redirect: 'error',
      cache: 'no-store',
    });
    const user = res.ok ? (await res.json()).user : null;
    if (user?.role !== 'admin' && !['manager','inventory','cashier'].includes(user?.shopRole)) {
      return new Response(null, { status: 403 });
    }
    revalidateTag('storefront', { expire: 0 });
    return new Response(null, { status: 204 });
  } catch {
    return new Response(null, { status: 503 });
  }
}
