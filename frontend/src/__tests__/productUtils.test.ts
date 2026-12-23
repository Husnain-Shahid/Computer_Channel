import { describe, expect, it } from 'vitest';
import {
  extractVerifiedUsedDetails,
  getEffectivePrice,
  getPrimaryProductImage,
  getSpecEntry,
  getSupportedCategories,
  isUsedLaptopProduct,
} from '@/lib/productUtils';
import type { Category, Product } from '@/types';

const makeProduct = (overrides: Partial<Product> = {}): Product => ({
  _id: 'prod-1',
  name: 'HP EliteBook 840 G8',
  brand: 'HP',
  category: 'Laptops',
  price: 200000,
  discount: 10,
  stock: 5,
  ...overrides,
});

describe('productUtils', () => {
  it('computes effective price using finalPrice when provided, or price minus discount', () => {
    expect(getEffectivePrice(makeProduct({ price: 100000, discount: 15 }))).toBe(85000);
    expect(getEffectivePrice(makeProduct({ price: 100000, discount: 15, finalPrice: 79999.6 }))).toBe(80000);
    expect(getEffectivePrice(makeProduct({ price: 50000, discount: 0 }))).toBe(50000);
  });

  it('returns primary product image or falls back to first image or null', () => {
    expect(getPrimaryProductImage(makeProduct({ images: [] }))).toBeNull();
    expect(
      getPrimaryProductImage(
        makeProduct({
          images: [
            { url: 'https://cdn.test/1.webp', isPrimary: false },
            { url: 'https://cdn.test/2.webp', isPrimary: true },
          ],
        })
      )
    ).toBe('https://cdn.test/2.webp');
    expect(
      getPrimaryProductImage(
        makeProduct({
          images: [{ url: 'https://cdn.test/first.webp', isPrimary: false }],
        })
      )
    ).toBe('https://cdn.test/first.webp');
  });

  it('matches spec keys case-insensitively ignoring punctuation and extracts verified used details', () => {
    const specs = {
      'Condition Grade': 'A+',
      'Battery Health': '92%',
      'Warranty Period': '3 Months Checking',
      'Cosmetic Condition': 'Minimal wear',
    };
    expect(getSpecEntry(specs, ['conditiongrade'])).toBe('A+');
    expect(getSpecEntry(undefined, ['Battery'])).toBeNull();

    const details = extractVerifiedUsedDetails(makeProduct({ specs }));
    expect(details).toEqual({
      conditionGrade: 'A+',
      batteryHealth: '92%',
      warranty: '3 Months Checking',
      cosmeticCondition: 'Minimal wear',
    });
  });

  it('detects used laptop products strictly from verified data without false positives on new items', () => {
    expect(isUsedLaptopProduct(makeProduct({ name: 'HP ProBook Used 640 G5' }))).toBe(true);
    expect(isUsedLaptopProduct(makeProduct({ specs: { Condition: 'Brand New' } }))).toBe(false);
    expect(isUsedLaptopProduct(makeProduct({ specs: { 'Battery Health': '88%' } }))).toBe(true);
    expect(isUsedLaptopProduct(makeProduct({ category: 'New Laptops', specs: { RAM: '16GB' } }))).toBe(false);
  });

  it('filters supported categories with active products or configured media', () => {
    const categories: Category[] = [
      { _id: 'c1', name: 'Laptops', slug: 'laptops', description: 'Business laptops' },
      { _id: 'c2', name: 'Empty Test Category', slug: 'empty-test-category', description: '' },
      { _id: 'c3', name: 'Accessories', slug: 'accessories', imageUrl: 'https://cdn.test/acc.webp' },
    ];
    const products: Product[] = [
      makeProduct({ category: 'Laptops', brand: 'HP' }),
      makeProduct({ _id: 'p2', category: 'Laptops', brand: 'Dell' }),
    ];

    const supported = getSupportedCategories(categories, products);
    expect(supported.map((c) => c.name)).toEqual(['Laptops', 'Accessories']);
    expect(supported[0].productCount).toBe(2);
    expect(supported[0].brands).toEqual(['HP', 'Dell']);
  });
});
