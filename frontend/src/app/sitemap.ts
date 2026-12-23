import { connection } from 'next/server';
import type { MetadataRoute } from 'next';
import { siteOrigin } from '@/lib/storeSeo';
import { fetchServerJson } from '@/lib/serverApi';

type ProductPage = { products: { _id: string }[]; pagination: { pages: number } };

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  await connection();
  const paths = new Set(['/', '/products', '/offers', '/updates', '/location']);
  let pages = 1;
  for (let page = 1; page <= pages; page++) {
    const suffix = page === 1 ? '' : '&page=' + page;
    const data = await fetchServerJson<ProductPage>('/products?limit=100' + suffix, 8000);
    if (!data) break;
    if (page === 1) pages = data.pagination.pages;
    for (const item of data.products) paths.add('/products/' + encodeURIComponent(item._id));
  }
  return Array.from(paths, path => ({ url: siteOrigin + path }));
}
