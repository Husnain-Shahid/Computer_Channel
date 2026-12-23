import type { Metadata } from 'next';
import { SaleEventClient } from '@/components/store/sale/SaleEventClient';

const backendOrigin = process.env.BACKEND_ORIGIN || 'http://localhost:5000';

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  try {
    const res = await fetch(`${backendOrigin}/api/sales/${encodeURIComponent(slug)}`, {
      next: { revalidate: 30, tags: ['storefront'] },
    });
    if (res.ok) {
      const data = await res.json();
      if (data?.event?.title) {
        return {
          title: `${data.event.title} | Computer Channel`,
          description:
            data.event.tagline || `Shop ${data.event.title} deals at Computer Channel.`,
        };
      }
    }
  } catch {
    // Fallback metadata when backend unreachable at build time
  }

  return {
    title: 'Sale Event | Computer Channel',
    description: 'Shop limited-time hardware deals at Computer Channel.',
  };
}

export default async function SaleEventPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  return <SaleEventClient slug={slug} />;
}
