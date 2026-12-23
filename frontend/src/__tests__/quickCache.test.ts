import { beforeEach, describe, expect, it, vi } from 'vitest';
import { getCached, invalidateCache, isCacheFresh, setCached } from '@/lib/quickCache';

describe('quickCache', () => {
  beforeEach(() => {
    invalidateCache();
  });

  it('stores, retrieves, and checks cache freshness', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-06-15T12:00:00.000Z'));

    setCached('products:list', [{ id: 1 }]);
    expect(getCached<Array<{ id: number }>>('products:list')).toEqual([{ id: 1 }]);
    expect(isCacheFresh('products:list', 30_000)).toBe(true);

    vi.advanceTimersByTime(31_000);
    expect(isCacheFresh('products:list', 30_000)).toBe(false);
    expect(isCacheFresh('missing:key', 30_000)).toBe(false);
    vi.useRealTimers();
  });

  it('invalidates by prefix or clears the entire cache', () => {
    setCached('cart:items', [1, 2]);
    setCached('cart:count', 2);
    setCached('sales:active', { live: [] });

    invalidateCache('cart:');
    expect(getCached('cart:items')).toBeUndefined();
    expect(getCached('cart:count')).toBeUndefined();
    expect(getCached('sales:active')).toEqual({ live: [] });

    invalidateCache();
    expect(getCached('sales:active')).toBeUndefined();
  });
});
