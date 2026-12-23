import type { Metadata } from 'next';
import { ProductDetailClient } from '@/components/store/product/ProductDetailClient';
import { fetchServerJson } from '@/lib/serverApi';
import type { Product, Review } from '@/types';

export const dynamic = 'force-dynamic';

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<Metadata> {
  const { id } = await params;
  const data = await fetchServerJson<{ product: Product }>(`/products/${encodeURIComponent(id)}`);
  const product = data?.product;

  if (!product) {
    return {
      title: 'Product Details — Computer Channel',
      description: 'Inspect hardware specifications, live stock, and verified pricing at Computer Channel.',
    };
  }

  return {
    title: `${product.name} (${product.brand}) — Computer Channel`,
    description:
      product.description?.trim() ||
      `Shop ${product.brand} ${product.name} in ${product.category} with verified specifications and live stock at Computer Channel.`,
  };
}

export default async function ProductDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;

  const [prodRes, revRes] = await Promise.all([
    fetchServerJson<{ product: Product }>(`/products/${encodeURIComponent(id)}`),
    fetchServerJson<{ reviews: Review[] }>(`/reviews/product/${encodeURIComponent(id)}`),
  ]);

  const product = prodRes?.product || null;
  const reviews = revRes?.reviews || [];

  let relatedProducts: Product[] = [];
  if (product?.category) {
    const relRes = await fetchServerJson<{ products: Product[] }>(
      `/products?category=${encodeURIComponent(product.category)}&limit=8`
    );
    relatedProducts = (relRes?.products || [])
      .filter((p) => p._id !== product._id)
      .slice(0, 4);
  }

  return (
    <ProductDetailClient
      initialProduct={product}
      initialReviews={reviews}
      initialRelated={relatedProducts}
    />
  );
}
