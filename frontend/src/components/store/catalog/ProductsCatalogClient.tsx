'use client';

import { Suspense, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import {
  ArrowUpDown,
  ChevronDown,
  ChevronUp,
  Cpu,
  Gamepad2,
  HardDrive,
  Headphones,
  Keyboard,
  Laptop,
  Monitor,
  Search,
  SlidersHorizontal,
  Smartphone,
  Sparkles,
  X,
} from 'lucide-react';
import { StoreNavbar } from '@/components/store/StoreNavbar';
import { StoreFooter } from '@/components/store/StoreFooter';
import { ProductCard } from '@/components/store/ProductCard';
import { useAuth } from '@/context/AuthContext';
import { apiClient } from '@/lib/apiClient';
import { getCached, isCacheFresh, setCached } from '@/lib/quickCache';
import type { CatalogPage, ConditionFilter } from '@/lib/catalog';

type CatalogProps = { initial: CatalogPage | null; initialQuery: string };

function pickCategoryIcon(name: string) {
  const lower = name.toLowerCase();
  if (lower.includes('laptop')) return Laptop;
  if (lower.includes('gam')) return Gamepad2;
  if (lower.includes('key') || lower.includes('accessor')) return Keyboard;
  if (lower.includes('pc') || lower.includes('monitor') || lower.includes('display')) return Monitor;
  if (lower.includes('ssd') || lower.includes('hdd') || lower.includes('storage')) return HardDrive;
  if (lower.includes('phone') || lower.includes('mobile')) return Smartphone;
  if (lower.includes('audio') || lower.includes('headset')) return Headphones;
  return Cpu;
}

function ProductsCatalogInner({ initial, initialQuery }: CatalogProps) {
  const searchParams = useSearchParams();
  const { user } = useAuth();
  const [data, setData] = useState(initial);
  const [wishlistNames, setWishlistNames] = useState<string[]>([]);

  const initialConditionParam = (searchParams.get('condition') || '').toLowerCase();
  const initialCondition: ConditionFilter =
    initialConditionParam === 'used'
      ? 'used'
      : initialConditionParam === 'new'
        ? 'new'
        : 'all';

  const [search, setSearch] = useState(searchParams.get('search') || '');
  const [category, setCategory] = useState(searchParams.get('category') || '');
  const [condition, setCondition] = useState<ConditionFilter>(initialCondition);
  const [selectedBrands, setSelectedBrands] = useState<string[]>(() => {
    const b = searchParams.get('brand');
    return b ? [b] : [];
  });
  const [selectedColors, setSelectedColors] = useState<string[]>([]);
  const [selectedSpecs, setSelectedSpecs] = useState<Record<string, string[]>>({});
  const [minPrice, setMinPrice] = useState('');
  const [maxPrice, setMaxPrice] = useState('');
  const [discountOnly, setDiscountOnly] = useState(false);
  const [inStockOnly, setInStockOnly] = useState(false);
  const [sort, setSort] = useState('newest');
  const [page, setPage] = useState(1);
  const [openSections, setOpenSections] = useState<Record<string, boolean>>({
    Condition: true,
    Brand: true,
    Price: true,
    Color: false,
    RAM: true,
    'RAM Type': false,
    Processor: true,
    'Processor Gen': false,
    'GPU Brand': true,
    'Drive Size': true,
    'Drive Type': false,
    'Screen Size': false,
  });
  const [loading, setLoading] = useState(!initial);
  const [error, setError] = useState('');
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);
  const [mobileSortOpen, setMobileSortOpen] = useState(false);

  const [retry, setRetry] = useState(0);
  const [lastQuery, setLastQuery] = useState(initial ? initialQuery : null);
  const params = new URLSearchParams();
  if (search) params.set('search', search);
  if (category) params.set('category', category);
  for (const brand of selectedBrands) params.append('brand', brand);
  if (condition !== 'all') params.set('condition', condition);
  for (const color of selectedColors) params.append('color', color);
  for (const [key, values] of Object.entries(selectedSpecs)) {
    for (const value of values) params.append('spec.' + key, value);
  }
  if (minPrice) params.set('min', minPrice);
  if (maxPrice) params.set('max', maxPrice);
  if (discountOnly) params.set('discount', '1');
  if (inStockOnly) params.set('stock', '1');
  if (sort !== 'newest') params.set('sort', sort);
  if (page > 1) params.set('page', String(page));
  const query = params.toString();

  useEffect(() => {
    if (lastQuery === query) {
      queueMicrotask(() => { setLoading(false); setError(''); });
      return;
    }
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setLoading(true);
      setError('');
      try {
        const res = await fetch('/catalog-data?' + query, { signal: controller.signal });
        if (!res.ok) throw new Error('The catalogue is temporarily unavailable.');
        const next: CatalogPage = await res.json();
        if (controller.signal.aborted) return;
        setData(next);
        if (next.page !== page) setPage(next.page);
        setLastQuery(query);
      } catch {
        if (!controller.signal.aborted) setError('The catalogue is temporarily unavailable.');
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }, 250);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [query, lastQuery, retry, page]);

  useEffect(() => {
    if (user?.role !== 'customer') return;
    let active = true;
    const wishlistKey = 'store:wishlistNames:' + (user._id || user.id || user.email);
    const cachedWishlist = getCached<string[]>(wishlistKey);
    Promise.resolve().then(() => {
      if (active) setWishlistNames(cachedWishlist ?? []);
    });
    const loadWishlist = () => {
      apiClient
        .get<{ items: Array<{ productName: string }> }>('/wishlist')
        .then((res) => {
          if (!active) return;
          const names = (res.data.items || []).map((i) => i.productName);
          setCached(wishlistKey, names);
          setWishlistNames(names);
        })
        .catch(() => {});
    };
    if (!isCacheFresh(wishlistKey, 30_000)) {
      loadWishlist();
    }
    window.addEventListener('cc-wishlist-updated', loadWishlist);
    return () => {
      active = false;
      window.removeEventListener('cc-wishlist-updated', loadWishlist);
    };
  }, [user]);

  const wishlistSet = useMemo(
    () => new Set(user?.role === 'customer' ? wishlistNames : []),
    [user?.role, wishlistNames]
  );

  const {
    supportedCategories = [], conditionCounts = { all: 0, newCount: 0, usedCount: 0 },
    brandFacets = [], colorFacets = [], specSectionsWithCounts = [],
    totalPages = 1, paginatedProducts = [], total = 0, allCount = 0,
  } = data ?? {};

  const toggleSection = (key: string) =>
    setOpenSections((prev) => ({ ...prev, [key]: !(prev[key] ?? true) }));

  const toggleBrand = (b: string) => {
    setPage(1);
    setSelectedBrands((prev) =>
      prev.includes(b) ? prev.filter((item) => item !== b) : [...prev, b]
    );
  };

  const toggleColor = (c: string) => {
    setPage(1);
    setSelectedColors((prev) =>
      prev.includes(c) ? prev.filter((item) => item !== c) : [...prev, c]
    );
  };

  const toggleSpecValue = (specKey: string, val: string) => {
    setPage(1);
    setSelectedSpecs((prev) => {
      const current = prev[specKey] || [];
      const next = current.includes(val)
        ? current.filter((v) => v !== val)
        : [...current, val];
      return { ...prev, [specKey]: next };
    });
  };

  const clearAll = () => {
    setSearch('');
    setCategory('');
    setCondition('all');
    setSelectedBrands([]);
    setSelectedColors([]);
    setSelectedSpecs({});
    setMinPrice('');
    setMaxPrice('');
    setDiscountOnly(false);
    setInStockOnly(false);
    setPage(1);
  };

  const activeChips: Array<{ label: string; onRemove: () => void }> = [];
  if (category) activeChips.push({ label: category, onRemove: () => setCategory('') });
  if (condition !== 'all') {
    activeChips.push({
      label: condition === 'used' ? 'Condition: Used / Pre-Owned' : 'Condition: New',
      onRemove: () => setCondition('all'),
    });
  }
  if (search) activeChips.push({ label: `Search: "${search}"`, onRemove: () => setSearch('') });
  if (minPrice || maxPrice) {
    activeChips.push({
      label: `Rs. ${minPrice || '0'} – ${maxPrice || 'Max'}`,
      onRemove: () => {
        setMinPrice('');
        setMaxPrice('');
      },
    });
  }
  for (const b of selectedBrands) activeChips.push({ label: b, onRemove: () => toggleBrand(b) });
  for (const c of selectedColors) activeChips.push({ label: c, onRemove: () => toggleColor(c) });
  if (discountOnly) {
    activeChips.push({ label: 'Discounted', onRemove: () => setDiscountOnly(false) });
  }
  if (inStockOnly) {
    activeChips.push({ label: 'In Stock', onRemove: () => setInStockOnly(false) });
  }
  for (const [k, vals] of Object.entries(selectedSpecs)) {
    for (const v of vals) {
      activeChips.push({ label: `${k}: ${v}`, onRemove: () => toggleSpecValue(k, v) });
    }
  }

  return (
    <div className="min-h-screen flex flex-col overflow-x-clip bg-white pb-14 text-slate-900 lg:pb-0">
      <StoreNavbar />

      {/* Architectural Dark Header Banner */}
      <section className="relative overflow-hidden bg-[#041229] py-7 text-white sm:py-10 lg:py-12">
        <div className="pointer-events-none absolute -right-24 -top-20 h-72 w-72 rounded-full bg-[#1D4ED8]/25 blur-3xl" />
        <div className="relative z-10 mx-auto max-w-[1320px] px-3 min-[380px]:px-4 sm:px-8">
          <div className="font-mono text-[11px] text-slate-400">
            <Link href="/" className="hover:text-white">
              Home
            </Link>{' '}
            / <span className="text-[#F45E0C]">Catalogue</span>
            {category && (
              <>
                {' '}
                / <span className="text-white">{category}</span>
              </>
            )}
          </div>

          <div className="mt-2.5 flex flex-col gap-4 sm:mt-3 sm:gap-5 lg:flex-row lg:items-end lg:justify-between">
            <div>
              <div className="inline-flex items-center gap-2 font-mono text-[10px] font-semibold uppercase tracking-[0.2em] text-[#F45E0C] sm:text-[11px] sm:tracking-[0.22em]">
                <Sparkles className="h-3.5 w-3.5" />
                Live Inventory Explorer
              </div>
              <h1 className="mt-1.5 font-display text-2xl font-bold tracking-tight sm:text-3xl lg:text-4xl">
                {search
                  ? `Results for "${search}"`
                  : category || 'All Hardware & Computers'}
              </h1>
              <p className="mt-1 text-xs text-slate-300 sm:text-sm">
                Filter across verified specifications, brand families, condition status, and real-time stock.
              </p>
            </div>

            {/* Inline Quick Search Input */}
            <div className="relative w-full max-w-md">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="search"
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
                placeholder="Filter by model, brand, CPU, RAM..."
                aria-label="Filter catalog products"
                className="w-full rounded-full border border-white/15 bg-white/10 py-2 pl-10 pr-4 text-sm text-white placeholder:text-slate-400 backdrop-blur-md focus:border-[#F45E0C] focus:bg-[#09152E] focus:outline-none sm:py-2.5"
              />
            </div>
          </div>
        </div>
      </section>

      <main className="mx-auto w-full max-w-[1320px] flex-1 px-3 py-5 min-[380px]:px-4 sm:px-8 sm:py-8">
        {/* Supported Category Navigation Bar */}
        <div className="flex items-center gap-2 overflow-x-auto border-b border-slate-200/80 pb-3.5 sm:gap-2.5 sm:pb-4 cc-scrollbar-thin">
          <button
            type="button"
            onClick={() => {
              setCategory('');
              setPage(1);
            }}
            className={`inline-flex shrink-0 items-center gap-1.5 rounded-full border px-3 py-1.5 text-[11px] font-semibold transition sm:gap-2 sm:px-4 sm:py-2 sm:text-xs ${
              category === ''
                ? 'border-[#0B4392] bg-[#0B4392] text-white shadow-xs'
                : 'border-slate-200 bg-white text-slate-700 hover:border-[#0B4392]/50 hover:text-[#0B4392]'
            }`}
          >
            <Cpu className="h-3.5 w-3.5" />
            <span>All Categories</span>
            <span className="font-mono text-[10px] opacity-80">({allCount})</span>
          </button>

          {supportedCategories.map((cat) => {
            const Icon = pickCategoryIcon(cat.name);
            const active = category.toLowerCase() === cat.name.toLowerCase();
            return (
              <button
                key={cat._id}
                type="button"
                onClick={() => {
                  setCategory(cat.name);
                  setPage(1);
                }}
                className={`inline-flex shrink-0 items-center gap-1.5 rounded-full border px-3 py-1.5 text-[11px] font-semibold transition sm:gap-2 sm:px-4 sm:py-2 sm:text-xs ${
                  active
                    ? 'border-[#0B4392] bg-[#0B4392] text-white shadow-xs'
                    : 'border-slate-200 bg-white text-slate-700 hover:border-[#0B4392]/50 hover:text-[#0B4392]'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{cat.name}</span>
                <span className="font-mono text-[10px] opacity-75">({cat.productCount})</span>
              </button>
            );
          })}
        </div>

        {/* Active Chips + Sort & Mobile Filter Trigger */}
        <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            {activeChips.map((chip, i) => (
              <span
                key={`${chip.label}-${i}`}
                className="inline-flex items-center gap-1.5 rounded-full border border-[#0B4392]/25 bg-blue-50/70 px-3 py-1 text-xs font-semibold text-[#0B4392]"
              >
                {chip.label}
                <button
                  type="button"
                  onClick={() => { setPage(1); chip.onRemove(); }}
                  className="rounded-full p-0.5 text-[#0B4392] hover:bg-[#0B4392] hover:text-white"
                  aria-label={`Remove ${chip.label}`}
                >
                  <X className="h-3 w-3" />
                </button>
              </span>
            ))}
            {activeChips.length > 0 && (
              <button
                type="button"
                onClick={clearAll}
                className="text-xs font-semibold text-[#F45E0C] hover:underline"
              >
                Reset all
              </button>
            )}
          </div>

          <div className="ml-auto flex w-full items-center justify-between gap-3 sm:w-auto sm:justify-end">
            <button
              type="button"
              onClick={() => setMobileFiltersOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 shadow-2xs hover:bg-slate-50 lg:hidden"
            >
              <SlidersHorizontal className="h-3.5 w-3.5 text-[#0B4392]" />
              <span>Filters{activeChips.length > 0 ? ` (${activeChips.length})` : ''}</span>
            </button>

            <div className="ml-auto flex items-center gap-3">
              <span className="font-mono text-xs text-slate-500">
                {total} item{total === 1 ? '' : 's'}
              </span>
              <select
                value={sort}
                onChange={(e) => { setPage(1); setSort(e.target.value); }}
                aria-label="Sort products"
                className="rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 shadow-2xs focus:border-[#0B4392] focus:outline-none"
              >
                <option value="newest">Sort: Featured &amp; Newest</option>
                <option value="price_asc">Price: Low to High</option>
                <option value="price_desc">Price: High to Low</option>
                <option value="discount_desc">Discount: Highest First</option>
              </select>
            </div>
          </div>
        </div>

        {/* Mobile Filter Drawer Backdrop */}
        {mobileFiltersOpen && (
          <div
            className="fixed inset-0 z-40 bg-[#041229]/60 backdrop-blur-xs lg:hidden"
            onClick={() => setMobileFiltersOpen(false)}
          />
        )}

        {/* Sidebar Filters + Product Grid */}
        <div className="mt-6 grid gap-8 lg:grid-cols-[265px_1fr]">
          <aside
            className={`${
              mobileFiltersOpen
                ? 'fixed inset-y-0 left-0 z-50 w-[85vw] max-w-xs overflow-y-auto bg-white p-5 shadow-2xl'
                : 'hidden'
            } space-y-4 lg:static lg:block lg:h-fit lg:w-auto lg:rounded-2xl lg:border lg:border-slate-200/90 lg:bg-slate-50/50 lg:p-5 lg:shadow-none`}
          >
            <div className="flex items-center justify-between border-b border-slate-200/80 pb-3">
              <h2 className="font-display text-base font-bold text-[#0B1220]">Refine Hardware</h2>
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={clearAll}
                  className="text-xs font-semibold text-[#0B4392] hover:text-[#F45E0C]"
                >
                  Clear all
                </button>
                <button
                  type="button"
                  onClick={() => setMobileFiltersOpen(false)}
                  aria-label="Close filters"
                  className="rounded-lg p-1 text-slate-500 hover:bg-slate-100 lg:hidden"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            {/* Condition Filter: New vs Used */}
            <div className="border-b border-slate-200/80 pb-4">
              <button
                type="button"
                onClick={() => toggleSection('Condition')}
                className="flex w-full items-center justify-between text-xs font-bold uppercase tracking-wider text-slate-700"
              >
                <span>Condition</span>
                {openSections.Condition ? (
                  <ChevronUp className="h-4 w-4 text-slate-400" />
                ) : (
                  <ChevronDown className="h-4 w-4 text-slate-400" />
                )}
              </button>
              {openSections.Condition && (
                <div className="mt-3 grid grid-cols-3 gap-1.5">
                  {(
                    [
                      { id: 'all', label: 'All', count: conditionCounts.all },
                      { id: 'new', label: 'New', count: conditionCounts.newCount },
                      { id: 'used', label: 'Used', count: conditionCounts.usedCount },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => {
                        setCondition(opt.id);
                        setPage(1);
                      }}
                      className={`rounded-xl border px-2 py-2 text-center text-xs font-semibold transition ${
                        condition === opt.id
                          ? 'border-[#0B4392] bg-[#0B4392] text-white'
                          : 'border-slate-200 bg-white text-slate-700 hover:border-[#0B4392]/40'
                      }`}
                    >
                      <div>{opt.label}</div>
                      <div className="font-mono text-[10px] opacity-75">{opt.count}</div>
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Brand */}
            <div className="border-b border-slate-200/80 pb-4">
              <button
                type="button"
                onClick={() => toggleSection('Brand')}
                className="flex w-full items-center justify-between text-xs font-bold uppercase tracking-wider text-slate-700"
              >
                <span>Brand</span>
                {openSections.Brand ? (
                  <ChevronUp className="h-4 w-4 text-slate-400" />
                ) : (
                  <ChevronDown className="h-4 w-4 text-slate-400" />
                )}
              </button>
              {openSections.Brand && (
                <div className="mt-3 max-h-48 space-y-2 overflow-y-auto cc-scrollbar-thin">
                  {brandFacets.length === 0 ? (
                    <span className="text-xs text-slate-400">No brands found</span>
                  ) : (
                    brandFacets.map(([b, count]) => (
                      <label
                        key={b}
                        className="flex cursor-pointer items-center justify-between text-xs font-medium text-slate-700"
                      >
                        <span className="flex items-center gap-2.5">
                          <input
                            type="checkbox"
                            checked={selectedBrands.includes(b)}
                            onChange={() => toggleBrand(b)}
                            className="h-4 w-4 rounded border-slate-300 accent-[#0B4392]"
                          />
                          <span>{b}</span>
                        </span>
                        <span className="font-mono text-[11px] text-slate-400">{count}</span>
                      </label>
                    ))
                  )}
                </div>
              )}
            </div>

            {/* Price Range */}
            <div className="border-b border-slate-200/80 pb-4">
              <button
                type="button"
                onClick={() => toggleSection('Price')}
                className="flex w-full items-center justify-between text-xs font-bold uppercase tracking-wider text-slate-700"
              >
                <span>Price Range (Rs.)</span>
                {openSections.Price ? (
                  <ChevronUp className="h-4 w-4 text-slate-400" />
                ) : (
                  <ChevronDown className="h-4 w-4 text-slate-400" />
                )}
              </button>
              {openSections.Price && (
                <div className="mt-3 space-y-2.5">
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      type="number"
                      min={0}
                      placeholder="Min"
                      value={minPrice}
                      onChange={(e) => {
                        setMinPrice(e.target.value);
                        setPage(1);
                      }}
                      className="w-full rounded-xl border border-slate-200 bg-white px-3 py-1.5 font-mono text-xs text-slate-800 placeholder:text-slate-400 focus:border-[#0B4392] focus:outline-none"
                    />
                    <input
                      type="number"
                      min={0}
                      placeholder="Max"
                      value={maxPrice}
                      onChange={(e) => {
                        setMaxPrice(e.target.value);
                        setPage(1);
                      }}
                      className="w-full rounded-xl border border-slate-200 bg-white px-3 py-1.5 font-mono text-xs text-slate-800 placeholder:text-slate-400 focus:border-[#0B4392] focus:outline-none"
                    />
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {[
                      { label: '≤ 50k', min: '', max: '50000' },
                      { label: '50k–100k', min: '50000', max: '100000' },
                      { label: '100k+', min: '100000', max: '' },
                    ].map((preset) => (
                      <button
                        key={preset.label}
                        type="button"
                        onClick={() => {
                          setMinPrice(preset.min);
                          setMaxPrice(preset.max);
                          setPage(1);
                        }}
                        className="rounded-lg border border-slate-200 bg-white px-2 py-1 font-mono text-[10px] font-semibold text-slate-600 hover:border-[#0B4392] hover:text-[#0B4392]"
                      >
                        {preset.label}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Discount & In-Stock Switches */}
            <div className="space-y-3 border-b border-slate-200/80 pb-4">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-700">On Discount Only</span>
                <button
                  type="button"
                  role="switch"
                  aria-checked={discountOnly}
                  onClick={() => {
                    setDiscountOnly((v) => !v);
                    setPage(1);
                  }}
                  className={`relative inline-flex h-5 w-10 items-center rounded-full transition ${
                    discountOnly ? 'bg-[#F45E0C]' : 'bg-slate-200'
                  }`}
                >
                  <span
                    className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white transition ${
                      discountOnly ? 'translate-x-5.5' : 'translate-x-1'
                    }`}
                  />
                </button>
              </div>

              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-700">In Stock Only</span>
                <button
                  type="button"
                  role="switch"
                  aria-checked={inStockOnly}
                  onClick={() => {
                    setInStockOnly((v) => !v);
                    setPage(1);
                  }}
                  className={`relative inline-flex h-5 w-10 items-center rounded-full transition ${
                    inStockOnly ? 'bg-[#0B4392]' : 'bg-slate-200'
                  }`}
                >
                  <span
                    className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white transition ${
                      inStockOnly ? 'translate-x-5.5' : 'translate-x-1'
                    }`}
                  />
                </button>
              </div>
            </div>

            {/* Color */}
            <div className="border-b border-slate-200/80 pb-4">
              <button
                type="button"
                onClick={() => toggleSection('Color')}
                className="flex w-full items-center justify-between text-xs font-bold uppercase tracking-wider text-slate-700"
              >
                <span>Color</span>
                {openSections.Color ? (
                  <ChevronUp className="h-4 w-4 text-slate-400" />
                ) : (
                  <ChevronDown className="h-4 w-4 text-slate-400" />
                )}
              </button>
              {openSections.Color && (
                <div className="mt-3 space-y-2">
                  {colorFacets.map(([c, count]) => (
                    <label
                      key={c}
                      className="flex cursor-pointer items-center justify-between text-xs font-medium text-slate-700"
                    >
                      <span className="flex items-center gap-2.5">
                        <input
                          type="checkbox"
                          checked={selectedColors.includes(c)}
                          onChange={() => toggleColor(c)}
                          className="h-4 w-4 rounded border-slate-300 accent-[#0B4392]"
                        />
                        <span>{c}</span>
                      </span>
                      {count > 0 && <span className="font-mono text-[11px] text-slate-400">{count}</span>}
                    </label>
                  ))}
                </div>
              )}
            </div>

            {/* Hardware Spec Facets */}
            {specSectionsWithCounts.map((sec) => {
              const isOpen = openSections[sec.key] ?? false;
              return (
                <div key={sec.key} className="border-b border-slate-200/80 pb-4 last:border-b-0">
                  <button
                    type="button"
                    onClick={() => toggleSection(sec.key)}
                    className="flex w-full items-center justify-between text-xs font-bold uppercase tracking-wider text-slate-700"
                  >
                    <span>{sec.label}</span>
                    {isOpen ? (
                      <ChevronUp className="h-4 w-4 text-slate-400" />
                    ) : (
                      <ChevronDown className="h-4 w-4 text-slate-400" />
                    )}
                  </button>
                  {isOpen && (
                    <div className="mt-3 max-h-48 space-y-2 overflow-y-auto cc-scrollbar-thin">
                      {sec.options.map(([val, count]) => (
                        <label
                          key={val}
                          className="flex cursor-pointer items-center justify-between text-xs font-medium text-slate-700"
                        >
                          <span className="flex items-center gap-2.5">
                            <input
                              type="checkbox"
                              checked={(selectedSpecs[sec.key] || []).includes(val)}
                              onChange={() => toggleSpecValue(sec.key, val)}
                              className="h-4 w-4 rounded border-slate-300 accent-[#0B4392]"
                            />
                            <span>{val}</span>
                          </span>
                          {count > 0 && (
                            <span className="font-mono text-[11px] text-slate-400">{count}</span>
                          )}
                        </label>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </aside>

          {/* Animated Product Grid */}
          <div className="min-w-0">
            {error && (
              <div className="mb-4 rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
                {error} <button onClick={() => setRetry(n => n + 1)} className="underline">Retry</button>
              </div>
            )}

            {loading ? (
              <div className="grid grid-cols-2 gap-2.5 min-[380px]:gap-3 sm:gap-5 md:grid-cols-3">
                {[1, 2, 3, 4, 5, 6].map((n) => (
                  <div key={n} className="h-60 sm:h-80 animate-pulse rounded-xl sm:rounded-2xl bg-slate-100" />
                ))}
              </div>
            ) : error ? null : allCount === 0 ? (
              <p className="rounded-2xl bg-slate-50 p-8 text-center">No products are listed right now.{' '}
                <Link href="/location" className="font-semibold underline">Contact the store</Link> for availability.
              </p>
            ) : paginatedProducts.length === 0 ? (
              <div className="rounded-3xl border border-dashed border-slate-200 bg-slate-50/70 p-10 sm:p-14 text-center">
                <Cpu className="mx-auto h-10 w-10 text-slate-300" />
                <h2 className="mt-3 font-display text-lg font-bold text-[#0B1220]">
                  No Matching Hardware Found
                </h2>
                <p className="mt-1 text-sm text-slate-500">
                  {condition === 'used'
                    ? 'No certified pre-owned listings currently match your filters.'
                    : 'Try clearing one or more specification, brand, or price filters.'}
                </p>
                <button
                  type="button"
                  onClick={clearAll}
                  className="mt-5 rounded-full bg-[#0B4392] px-6 py-2.5 text-xs font-bold text-white transition hover:bg-[#F45E0C]"
                >
                  Reset All Filters
                </button>
              </div>
            ) : (
              <>
                <div className="grid grid-cols-2 gap-2.5 min-[380px]:gap-3 sm:gap-5 md:grid-cols-3">
                  {paginatedProducts.map((p, idx) => (
                    <div
                      key={p._id}
                      className="min-w-0 animate-cc-fade-up"
                      style={{ animationDelay: `${Math.min(idx * 35, 280)}ms` }}
                    >
                      <ProductCard
                        product={p}
                        initialWishlisted={wishlistSet.has(p.name)}
                      />
                    </div>
                  ))}
                </div>

                {totalPages > 1 && (
                  <div className="mt-8 flex flex-wrap items-center justify-center gap-2 sm:mt-10">
                    <button
                      type="button"
                      disabled={page <= 1}
                      onClick={() => setPage((p) => Math.max(1, p - 1))}
                      className="rounded-full border border-slate-200 px-4 py-1.5 text-xs font-semibold text-slate-700 disabled:opacity-40"
                    >
                      Previous
                    </button>
                    {Array.from({ length: Math.min(7, totalPages) }, (_, i) => Math.max(1, Math.min(page - 3, totalPages - 6)) + i).map((num) => (
                      <button
                        key={num}
                        type="button"
                        onClick={() => setPage(num)}
                        className={`h-8 w-8 rounded-full font-mono text-xs font-bold transition ${
                          num === page
                            ? 'bg-[#0B4392] text-white'
                            : 'border border-slate-200 text-slate-700 hover:bg-slate-50'
                        }`}
                      >
                        {num}
                      </button>
                    ))}
                    <button
                      type="button"
                      disabled={page >= totalPages}
                      onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                      className="rounded-full border border-slate-200 px-4 py-1.5 text-xs font-semibold text-slate-700 disabled:opacity-40"
                    >
                      Next
                    </button>
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      </main>

      {/* Mobile Sort Sheet Overlay */}
      {mobileSortOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Sort products"
          onClick={() => setMobileSortOpen(false)}
          className="fixed inset-0 z-40 flex items-end bg-[#041229]/60 backdrop-blur-xs lg:hidden"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="animate-cc-fade-up w-full rounded-t-3xl bg-white p-5 pb-8 shadow-2xl"
          >
            <div className="mb-3 flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="font-display text-base font-bold text-[#0B1220]">Sort Hardware By</h3>
              <button
                type="button"
                onClick={() => setMobileSortOpen(false)}
                className="rounded-full p-1 text-slate-500 hover:bg-slate-100"
                aria-label="Close sort sheet"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="space-y-2">
              {[
                { id: 'newest', label: 'Featured & Newest' },
                { id: 'price_asc', label: 'Price: Low to High' },
                { id: 'price_desc', label: 'Price: High to Low' },
                { id: 'discount_desc', label: 'Discount: Highest First' },
              ].map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => {
                    setSort(opt.id);
                    setPage(1);
                    setMobileSortOpen(false);
                  }}
                  className={`flex w-full items-center justify-between rounded-xl px-4 py-3 text-left text-xs font-semibold transition ${
                    sort === opt.id
                      ? 'bg-[#0B4392] text-white'
                      : 'bg-slate-50 text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  <span>{opt.label}</span>
                  {sort === opt.id && (
                    <span className="h-2 w-2 rounded-full bg-[#F45E0C]" />
                  )}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Sticky Bottom Utility Bar on Mobile/Tablet (PriceOye-inspired Filter / Sort Split) */}
      <div className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-2 border-t border-slate-200 bg-white/95 backdrop-blur-md shadow-[0_-6px_24px_rgba(11,18,32,0.08)] lg:hidden">
        <button
          type="button"
          onClick={() => setMobileSortOpen(true)}
          className="flex items-center justify-center gap-2 bg-[#041229] py-3.5 text-xs font-bold text-white transition active:opacity-90"
        >
          <ArrowUpDown className="h-3.5 w-3.5 text-[#F45E0C]" />
          <span>Sort By</span>
        </button>
        <button
          type="button"
          onClick={() => setMobileFiltersOpen(true)}
          className="flex items-center justify-center gap-2 bg-[#0B4392] py-3.5 text-xs font-bold text-white transition active:opacity-90"
        >
          <SlidersHorizontal className="h-3.5 w-3.5 text-[#F45E0C]" />
          <span>
            Filter By{activeChips.length > 0 ? ` (${activeChips.length})` : ''}
          </span>
        </button>
      </div>

      <StoreFooter />
    </div>
  );
}

function ProductsCatalogRouterWrapper(props: CatalogProps) {
  const searchParams = useSearchParams();
  return <ProductsCatalogInner key={searchParams.toString()} {...props} />;
}

export function ProductsCatalogClient(props: CatalogProps) {
  return (
    <Suspense fallback={<div className="min-h-screen bg-white" />}>
      <ProductsCatalogRouterWrapper {...props} />
    </Suspense>
  );
}
