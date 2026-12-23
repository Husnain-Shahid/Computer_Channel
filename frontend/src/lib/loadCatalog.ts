import { buildCatalog } from './catalog';
import { fetchServerJson } from './serverApi';
import type { Product, Category } from '@/types';

type Batch = { products: Product[]; pagination: { pages: number } };

// Keep filter combinations out of the shared cache. Only anonymous API batches are cached.
export async function loadCatalog(params: URLSearchParams, timeout = 2500) {
  const [first, categories] = await Promise.all([
    fetchServerJson<Batch>('/products?limit=100', timeout),
    fetchServerJson<{ categories: Category[] }>('/categories', timeout),
  ]);
  if (!first || !categories) return null;
  const products = new Map(first.products.map(product => [product._id, product]));
  for (let page = 2; page <= first.pagination.pages; page++) {
    const batch = await fetchServerJson<Batch>('/products?limit=100&page=' + page, timeout);
    if (!batch) return null;
    for (const item of batch.products) products.set(item._id, item);
  }
  return buildCatalog([...products.values()], categories.categories, params);
}
