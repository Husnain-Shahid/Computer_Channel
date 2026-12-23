import { expect, it, vi } from 'vitest';
import { productJsonLd, siteOrigin } from '@/lib/storeSeo';
import sitemap from '@/app/sitemap';
import { fetchServerJson } from '@/lib/serverApi';

vi.mock('next/server', () => ({ connection: async () => {} }));
vi.mock('@/lib/serverApi', () => ({ fetchServerJson: vi.fn() }));

it('matches visible prices and keeps product text inside JSON', () => {
  const text = productJsonLd({
    _id: '123', name: '</script>', brand: 'Example', category: 'Computers',
    stock: 0, price: 100, discount: 5, finalPrice: 90,
  });
  expect(text).not.toContain('<');
  expect(JSON.parse(text).offers).toMatchObject({
    price: 90, priceCurrency: 'PKR', availability: 'https://schema.org/OutOfStock',
  });
});

it('includes paginated public items and skips duplicate URLs', async () => {
  vi.mocked(fetchServerJson)
    .mockResolvedValueOnce({ products: [{ _id: 'a' }], pagination: { pages: 2 } })
    .mockResolvedValueOnce({ products: [{ _id: 'a' }, { _id: 'b' }] });
  const urls = (await sitemap()).map(item => item.url);
  expect(urls.filter(url => url.includes('/products/'))).toEqual([
    siteOrigin + '/products/a', siteOrigin + '/products/b',
  ]);
  expect(urls).not.toContain(siteOrigin + '/admin');
});

it('keeps public navigation discoverable during a cold start', async () => {
  vi.mocked(fetchServerJson).mockResolvedValueOnce(null);
  expect(await sitemap()).toContainEqual({ url: siteOrigin + '/products' });
});
