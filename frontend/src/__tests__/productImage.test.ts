import { expect, it } from 'vitest';
import { productImage } from '@/lib/productImage';

const image = 'https://res.cloudinary.com/demo/image/upload/v123/laptop.png';
it('provides responsive versions of original Cloudinary uploads', () => {
  const card = productImage(image, 'card');
  expect(card.srcSet).toContain('c_limit,w_240/f_auto/q_auto/v123/laptop.png 240w');
  expect(card.srcSet).toContain('768w');
  expect(productImage(image, 'thumb').src).toContain('w_192');
});
it('leaves external and signed URLs unchanged', () => {
  for (const src of ['https://example.org/a.jpg', image + '?signature=1', image.replace('v123', 's--sig--/v123')]) {
    expect(productImage(src, 'card').src).toBe(src);
    expect(productImage(src, 'card').srcSet).toBeUndefined();
  }
});
