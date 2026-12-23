import { expect, it, vi } from 'vitest';
import { buildCatalog } from '@/lib/catalog';
import { loadCatalog } from '@/lib/loadCatalog';
import { fetchServerJson } from '@/lib/serverApi';

vi.mock('@/lib/serverApi', () => ({ fetchServerJson: vi.fn() }));
const products = Array.from({ length: 105 }, (_, n) => ({
  _id: String(n), name: 'Notebook ' + n, category: 'Laptops', brand: n % 2 ? 'A' : 'B',
  specs: { RAM: '16 GB' }, price: 1000 + n, stock: n, discount: 0,
}));

it('paginates beyond 100 and preserves category counts', async () => {
  vi.mocked(fetchServerJson).mockResolvedValueOnce({ pagination: { pages: 2 }, products: products.slice(0, 100) })
    .mockResolvedValueOnce({ categories: [] }).mockResolvedValueOnce({ products: products.slice(100) });
  const result = await loadCatalog(new URLSearchParams('page=9'));
  expect(result?.paginatedProducts).toEqual(products.slice(96));
  expect(result?.supportedCategories[0].productCount).toBe(105);
  expect(result?.total).toBe(105);
});

it('uses all matches before slicing and normalizes specs', () => {
  const data = buildCatalog(products, [], new URLSearchParams('brand=B&stock=1&sort=price_desc&spec.RAM=16GB'));
  expect(data.total).toBe(52);
  expect(data.paginatedProducts).toHaveLength(12);
  expect(data.paginatedProducts[0]._id).toBe('104');
});

it('uses effective prices and handles empty results', () => {
  const data = buildCatalog([{ ...products[0], finalPrice: 500 }], [], new URLSearchParams('max=501'));
  expect(data.total).toBe(1);
  expect(buildCatalog([], [], new URLSearchParams()).totalPages).toBe(1);
});
