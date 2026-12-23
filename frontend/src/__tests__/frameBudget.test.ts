import { expect, it } from 'vitest';
import { nextQuality } from '@/lib/frameBudget';

it('ignores isolated stalls, limits reductions and restores gradually', () => {
  expect(nextQuality(20, 0, 1.5, 1.5)).toEqual({ streak: -1, dpr: 1.5 });
  expect(nextQuality(32, -1, 1.5, 1.5).dpr).toBe(1.3);
  expect(nextQuality(35, -1, 0.8, 1.5).dpr).toBe(0.8);
  expect(nextQuality(60, 3, 1.1, 1.5).dpr).toBeCloseTo(1.2);
  expect(nextQuality(60, 3, 1.5, 1.5).dpr).toBe(1.5);
});
