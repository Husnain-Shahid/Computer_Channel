import type { Product } from '@/types';
import { getEffectivePrice, getPrimaryProductImage } from './productUtils';

export const siteOrigin = 'https://computer-channel.vercel.app';

export function productJsonLd(product: Product) {
  const image = getPrimaryProductImage(product);
  return JSON.stringify({
    '@context': 'https://schema.org',
    '@type': 'Product',
    name: product.name,
    brand: { '@type': 'Brand', name: product.brand },
    category: product.category,
    description: product.description || undefined,
    image: image || undefined,
    offers: {
      '@type': 'Offer',
      url: siteOrigin + '/products/' + encodeURIComponent(product._id),
      priceCurrency: 'PKR',
      price: getEffectivePrice(product),
      availability: 'https://schema.org/' + (product.stock > 0 ? 'InStock' : 'OutOfStock'),
    },
  }).replace(/</g, '\\u003c');
}
