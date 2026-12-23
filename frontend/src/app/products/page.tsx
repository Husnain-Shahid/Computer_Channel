import type { Metadata } from 'next';
import { ProductsCatalogClient } from '@/components/store/catalog/ProductsCatalogClient';
import { fetchServerJson } from '@/lib/serverApi';
import type { Category, Product } from '@/types';

import { connection } from 'next/server';

export const metadata: Metadata = {
  alternates: { canonical: '/products' },
  title: 'Hardware Catalogue — Computer Channel',
  description:
    'Browse laptops, desktop PCs, gaming equipment, and accessories with real-time stock, specification filters, and verified pricing at Computer Channel.',
};

export default async function ProductsPage() {
  await connection();
  const [productsPayload, categoriesPayload] = await Promise.all([
    fetchServerJson<{ products: Product[] }>('/products?limit=100'),
    fetchServerJson<{ categories: Category[] }>('/categories'),
  ]);

  return (
    <ProductsCatalogClient
      initialProducts={productsPayload?.products || []}
      initialCategories={categoriesPayload?.categories || []}
    />
  );
}
