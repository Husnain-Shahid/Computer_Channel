import type { Metadata } from 'next';
import { ProductsCatalogClient } from '@/components/store/catalog/ProductsCatalogClient';
import { loadCatalog } from '@/lib/loadCatalog';

export const metadata: Metadata = {
  alternates: { canonical: '/products' },
  title: 'Hardware Catalogue — Computer Channel',
  description:
    'Browse laptops, desktop PCs, gaming equipment, and accessories with real-time stock, specification filters, and verified pricing at Computer Channel.',
};

export default async function ProductsPage({ searchParams }: PageProps<'/products'>) {
  const input = await searchParams;
  const query = new URLSearchParams();
  for (const key of ['search', 'category', 'brand', 'condition']) {
    const value = input[key];
    if (typeof value === 'string' && value) query.set(key, value);
  }
  const initial = await loadCatalog(query);
  return <ProductsCatalogClient initial={initial} initialQuery={query.toString()} />;
}
