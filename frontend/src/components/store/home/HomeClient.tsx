'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { ArrowRight, ChevronRight, Clock, Flame, Megaphone } from 'lucide-react';
import { StoreNavbar } from '@/components/store/StoreNavbar';
import { StoreFooter } from '@/components/store/StoreFooter';
import { ProductCard } from '@/components/store/ProductCard';
import { Countdown } from '@/components/store/sale/Countdown';
import { HeroShowcase3D } from '@/components/store/hero/HeroShowcase3D';
import { CategoryShowcaseGrid } from '@/components/store/home/CategoryShowcaseGrid';
import { HardwareLab3DSection } from '@/components/store/home/HardwareLab3DSection';
import { FeaturedProductsSection } from '@/components/store/home/FeaturedProductsSection';
import { UsedLaptopsSection } from '@/components/store/home/UsedLaptopsSection';
import { useAuth } from '@/context/AuthContext';
import { useActiveSales } from '@/hooks/useActiveSales';
import { apiClient } from '@/lib/apiClient';
import { getCached, isCacheFresh, setCached } from '@/lib/quickCache';
import { DEFAULT_CATEGORY_FALLBACK, resolveCategoryImage } from '@/lib/categoryImages';
import { scoreProductRichness } from '@/lib/productUtils';
import type { Category, DailyUpdate, Offer, Product } from '@/types';

function CategoryDeepDiveSection({
  categoryName,
  categoryImageUrl,
  products,
  wishlistSet,
}: {
  categoryName: string;
  categoryImageUrl?: string;
  products: Product[];
  wishlistSet: Set<string>;
}) {
  const [activeBrand, setActiveBrand] = useState('All');
  const [failedUrl, setFailedUrl] = useState<string | null>(null);

  const candidateImg = resolveCategoryImage(categoryName, categoryImageUrl);
  const imgSrc = failedUrl === candidateImg ? DEFAULT_CATEGORY_FALLBACK : candidateImg;

  const categoryBrands = useMemo(() => {
    const set = new Set<string>();
    for (const p of products) {
      if (p.brand && p.brand.trim()) set.add(p.brand);
    }
    return ['All', ...Array.from(set)];
  }, [products]);

  const visibleProducts = useMemo(() => {
    if (activeBrand === 'All') return products.slice(0, 4);
    return products
      .filter((p) => p.brand.toLowerCase() === activeBrand.toLowerCase())
      .slice(0, 4);
  }, [products, activeBrand]);

  const seeAllHref =
    activeBrand === 'All'
      ? `/products?category=${encodeURIComponent(categoryName)}`
      : `/products?category=${encodeURIComponent(categoryName)}&brand=${encodeURIComponent(activeBrand)}`;

  return (
    <section className="mx-auto max-w-[1320px] px-3 py-6 min-[380px]:px-4 sm:px-8 sm:py-8">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2.5 border-b border-slate-200/80 pb-3 sm:mb-5 sm:gap-4">
        <div className="flex min-w-0 max-w-full items-center gap-1.5 overflow-x-auto cc-scrollbar-thin sm:gap-2">
          {categoryBrands.map((brandName) => {
            const isActive = activeBrand === brandName;
            return (
              <button
                key={brandName}
                type="button"
                onClick={() => setActiveBrand(brandName)}
                className={`shrink-0 rounded-full px-3 py-1 text-[11px] font-semibold transition sm:px-3.5 sm:py-1.5 sm:text-xs ${
                  isActive
                    ? 'bg-[#0B4392] text-white shadow-2xs'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200 hover:text-slate-900'
                }`}
              >
                {brandName === 'All' ? `All ${categoryName}` : brandName}
              </button>
            );
          })}
        </div>

        <Link
          href={seeAllHref}
          className="inline-flex shrink-0 items-center gap-1 text-xs font-bold text-[#0B4392] hover:text-[#F45E0C]"
        >
          See All {categoryName} <ChevronRight className="h-4 w-4" />
        </Link>
      </div>

      <div className="grid min-w-0 gap-3 sm:gap-5 lg:grid-cols-[260px_1fr]">
        <Link
          href={seeAllHref}
          className="group relative flex min-h-[116px] flex-row items-center justify-between gap-4 overflow-hidden rounded-2xl border border-slate-200/80 bg-[#041229] p-4 text-white shadow-md transition-all duration-300 hover:-translate-y-0.5 hover:shadow-xl sm:min-h-[160px] sm:rounded-3xl sm:p-6 lg:min-h-[320px] lg:flex-col lg:items-start"
        >
          <img
            src={imgSrc}
            alt={categoryName}
            onError={() => {
              if (imgSrc !== DEFAULT_CATEGORY_FALLBACK) setFailedUrl(candidateImg);
            }}
            className="absolute inset-0 h-full w-full object-cover opacity-60 transition-transform duration-700 group-hover:scale-110"
          />
          <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#041229] via-[#041229]/70 to-[#061838]/40" />

          <div className="relative z-10 min-w-0">
            <span className="inline-block rounded-full bg-[#F45E0C] px-2.5 py-0.5 font-mono text-[9.5px] font-bold uppercase tracking-wider text-white sm:text-[10px]">
              Collection
            </span>
            <h3 className="mt-1.5 truncate font-display text-xl font-bold tracking-tight text-white sm:mt-2.5 sm:text-2xl">
              {categoryName}
            </h3>
            <p className="mt-0.5 font-mono text-[10.5px] text-slate-300 sm:mt-1 sm:text-[11px]">
              {products.length} {products.length === 1 ? 'model' : 'models'} stocked
            </p>
          </div>

          <span className="relative z-10 inline-flex shrink-0 items-center gap-1.5 rounded-full border border-white/20 bg-white/10 px-3.5 py-1.5 text-xs font-semibold text-white backdrop-blur-xs transition group-hover:border-[#F45E0C] group-hover:bg-[#F45E0C] sm:px-4 sm:py-2 lg:mt-auto">
            Explore
            <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
          </span>
        </Link>

        <div className="grid min-w-0 grid-cols-2 gap-2.5 min-[380px]:gap-3 sm:gap-4 lg:grid-cols-4">
          {visibleProducts.map((p) => (
            <ProductCard
              key={p._id}
              product={p}
              initialWishlisted={wishlistSet.has(p.name)}
            />
          ))}
        </div>
      </div>
    </section>
  );
}

function formatUpdateDate(u: DailyUpdate): string {
  const raw = u.publishedDate || u.createdAt;
  if (!raw) return 'Store Dispatch';
  const parsed = new Date(raw);
  return Number.isNaN(parsed.getTime()) ? 'Store Dispatch' : parsed.toLocaleDateString();
}

interface HomeClientProps {
  incomplete?: boolean;
  initialProducts?: Product[];
  initialCategories?: Category[];
  initialOffers?: Offer[];
  initialUpdates?: DailyUpdate[];
}

export function HomeClient({
  incomplete = false,
  initialProducts = [],
  initialCategories = [],
  initialOffers = [],
  initialUpdates = [],
}: HomeClientProps) {
  const { user } = useAuth();
  const { primaryLive, upcomingSale, serverNow, refetch: refetchSales } = useActiveSales();

  const [products, setProducts] = useState<Product[]>(initialProducts);
  const [categories, setCategories] = useState<Category[]>(initialCategories);
  const [offers, setOffers] = useState<Offer[]>(initialOffers);
  const [updates, setUpdates] = useState<DailyUpdate[]>(initialUpdates);
  const [wishlistNames, setWishlistNames] = useState<string[]>([]);
  const [loading, setLoading] = useState(incomplete);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let active = true;
    if (!incomplete) {
      setCached('home:products', initialProducts);
      setCached('store:categories', initialCategories);
      setCached('home:offers', initialOffers);
      setCached('home:updates', initialUpdates);
      return;
    }
    const cachedProducts = getCached<Product[]>('home:products');
    const cachedCategories = getCached<Category[]>('store:categories');
    const cachedOffers = getCached<Offer[]>('home:offers');
    const cachedUpdates = getCached<DailyUpdate[]>('home:updates');

    if (cachedProducts && cachedCategories && cachedOffers && cachedUpdates) {
      Promise.resolve().then(() => {
        if (!active) return;
        setProducts(cachedProducts);
        setCategories(cachedCategories);
        setOffers(cachedOffers);
        setUpdates(cachedUpdates);
        setLoading(false);
      });
    }

    if (
      (isCacheFresh('home:products', 30_000) &&
        isCacheFresh('store:categories', 30_000) &&
        isCacheFresh('home:offers', 30_000) &&
        isCacheFresh('home:updates', 30_000))
    ) {
      return () => {
        active = false;
      };
    }

    const controller = new AbortController();
    const config = { signal: controller.signal, timeout: 75000 };
    Promise.all([
      apiClient.get<{ products: Product[] }>('/products', { ...config, params: { limit: 60, sort: 'newest' } }),
      apiClient.get<{ categories: Category[] }>('/categories', config),
      apiClient.get<{ offers: Offer[] }>('/offers/active', config),
      apiClient.get<{ updates: DailyUpdate[] }>('/daily-updates', config),
    ])
      .then(([pRes, cRes, oRes, uRes]) => {
        if (!active) return;
        const nextProducts = pRes.data.products || [];
        const nextCategories = cRes.data.categories || [];
        const nextOffers = oRes.data.offers || [];
        const nextUpdates = uRes.data.updates || [];
        setCached('home:products', nextProducts);
        setCached('store:categories', nextCategories);
        setCached('home:offers', nextOffers);
        setCached('home:updates', nextUpdates);
        setProducts(nextProducts);
        setCategories(nextCategories);
        setOffers(nextOffers);
        setUpdates(nextUpdates);
      })
      .catch(() => { if (active) setFailed(true); })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
      controller.abort();
    };
  }, [attempt, incomplete, initialProducts, initialCategories, initialOffers, initialUpdates]);

  useEffect(() => {
    if (user?.role !== 'customer') return;
    let active = true;
    const wishlistKey = 'store:wishlistNames:' + (user._id || user.id || user.email);
    const cachedWishlist = getCached<string[]>(wishlistKey);
    Promise.resolve().then(() => {
      if (active) setWishlistNames(cachedWishlist ?? []);
    });
    const fetchWishlist = () => {
      apiClient
        .get<{ items: Array<{ productName: string }> }>('/wishlist')
        .then((res) => {
          const names = (res.data.items || []).map((i) => i.productName);
          setCached(wishlistKey, names);
          if (active) setWishlistNames(names);
        })
        .catch(() => {});
    };
    if (!isCacheFresh(wishlistKey, 30_000)) {
      fetchWishlist();
    }
    window.addEventListener('cc-wishlist-updated', fetchWishlist);
    return () => {
      active = false;
      window.removeEventListener('cc-wishlist-updated', fetchWishlist);
    };
  }, [user]);

  const wishlistSet = useMemo(
    () => new Set(user?.role === 'customer' ? wishlistNames : []),
    [user?.role, wishlistNames]
  );

  const curatedProducts = useMemo(
    () => [...products].sort((a, b) => scoreProductRichness(b) - scoreProductRichness(a)),
    [products]
  );

  const heroSpotlightProducts = useMemo(() => {
    const laptopsFirst = curatedProducts.filter((p) => /laptop/i.test(p.category || ''));
    const pool = laptopsFirst.length > 0 ? laptopsFirst : curatedProducts;
    return [...pool].sort((a, b) => {
      const aIsHp = /\bhp\b/i.test(a.brand || '') || /\bhp\b/i.test(a.name || '') ? 1 : 0;
      const bIsHp = /\bhp\b/i.test(b.brand || '') || /\bhp\b/i.test(b.name || '') ? 1 : 0;
      if (bIsHp !== aIsHp) return bIsHp - aIsHp;
      return scoreProductRichness(b) - scoreProductRichness(a);
    });
  }, [curatedProducts]);

  const saleProducts = useMemo(
    () => curatedProducts.filter((p) => (p.discount || 0) > 0).slice(0, 4),
    [curatedProducts]
  );

  const categoryShowcases = useMemo(() => {
    const grouped = new Map<string, Product[]>();
    for (const p of curatedProducts) {
      if (!p.category) continue;
      const list = grouped.get(p.category) || [];
      list.push(p);
      grouped.set(p.category, list);
    }
    return Array.from(grouped.entries()).slice(0, 3);
  }, [curatedProducts]);

  return (
    <div className="min-h-screen flex flex-col overflow-x-clip bg-white text-slate-900">
      <StoreNavbar transparentOverHero />

      <main className="flex-1">
        {/* 2. Immersive Full-Viewport WebGL 3D Hero */}
        <HeroShowcase3D featuredProducts={heroSpotlightProducts} />

        {(loading || failed) && (
          <div role="status" className="mx-auto max-w-5xl px-4 py-5 text-center">
            {failed ? (
              <>Some store data is unavailable.{' '}
                <button className="font-semibold underline" onClick={() => {
                  setFailed(false);
                  setLoading(true);
                  setAttempt((value) => value + 1);
                }}>Retry</button>
              </>
            ) : 'Loading the store. The first visit can take about a minute.'}
          </div>
        )}

        {/* 3. Interactive Category Showcase (Strictly Data-Supported Categories) */}
        <CategoryShowcaseGrid categories={categories} products={products} />

        {/* Live Mega Sale / Upcoming Sale / Active Hardware Offers */}
        {primaryLive ? (
          <section className="mx-auto max-w-[1320px] space-y-4 px-3 py-5 min-[380px]:px-4 sm:space-y-6 sm:px-8 sm:py-6">
            <div
              className="relative overflow-hidden rounded-2xl border border-white/15 p-4 text-white shadow-xl sm:rounded-3xl sm:p-8 lg:p-10"
              style={{
                background: `linear-gradient(135deg, #041229 0%, ${primaryLive.themeColor || '#F45E0C'} 100%)`,
              }}
            >
              {primaryLive.bannerImage && (
                <img
                  src={primaryLive.bannerImage}
                  alt={primaryLive.title}
                  className="absolute inset-0 h-full w-full object-cover opacity-20"
                />
              )}
              <div className="relative z-10 flex flex-col gap-4 sm:gap-6 md:flex-row md:items-center md:justify-between">
                <div className="space-y-2.5 sm:space-y-3">
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-white/25 bg-white/10 px-3 py-1 font-mono text-[10px] font-bold uppercase tracking-widest backdrop-blur-md sm:px-3.5 sm:text-[11px]">
                    <Flame className="h-3.5 w-3.5 text-amber-300" />
                    {primaryLive.badgeText || 'LIVE SALE'}
                  </span>
                  <h2 className="font-display text-2xl font-bold tracking-tight sm:text-3xl lg:text-4xl">
                    {primaryLive.title}
                  </h2>
                  {primaryLive.tagline && (
                    <p className="max-w-xl text-xs text-white/85 sm:text-sm">{primaryLive.tagline}</p>
                  )}
                  <div className="pt-1">
                    <Link
                      href={`/sale/${primaryLive.slug}`}
                      className="inline-flex items-center gap-2 rounded-full bg-white px-5 py-2 text-xs font-bold text-[#0B1220] shadow-md transition hover:bg-[#F45E0C] hover:text-white sm:px-6 sm:py-2.5"
                    >
                      Shop the Sale
                      <ArrowRight className="h-4 w-4" />
                    </Link>
                  </div>
                </div>

                <div className="self-start rounded-2xl border border-white/15 bg-[#041229]/60 p-3 backdrop-blur-md sm:p-4 md:self-auto">
                  <div className="mb-1.5 flex items-center gap-1.5 font-mono text-[10px] font-bold uppercase tracking-widest text-amber-200 sm:mb-2">
                    <Clock className="h-3.5 w-3.5" />
                    Ends In
                  </div>
                  <Countdown
                    targetDate={primaryLive.endDate}
                    serverNow={serverNow}
                    onComplete={() => refetchSales(true)}
                  />
                </div>
              </div>
            </div>

            {(primaryLive.products || []).length > 0 && (
              <div className="grid grid-cols-2 gap-2.5 min-[380px]:gap-3 sm:gap-4 lg:grid-cols-4">
                {(primaryLive.products || []).slice(0, 4).map((p) => (
                  <ProductCard
                    key={p._id}
                    product={p}
                    compact
                    showSaleProgress
                    initialWishlisted={wishlistSet.has(p.name)}
                  />
                ))}
              </div>
            )}
          </section>
        ) : (
          <>
            {upcomingSale && (
              <section className="mx-auto max-w-[1320px] px-3 py-5 min-[380px]:px-4 sm:px-8 sm:py-6">
                <div
                  className="relative overflow-hidden rounded-2xl p-4 text-white shadow-lg sm:rounded-3xl sm:p-8"
                  style={{
                    background: `linear-gradient(120deg, #041229 0%, ${upcomingSale.themeColor || '#F45E0C'} 100%)`,
                  }}
                >
                  <div className="relative z-10 flex flex-col gap-4 sm:gap-5 md:flex-row md:items-center md:justify-between">
                    <div>
                      <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 font-mono text-[10px] font-bold uppercase tracking-widest text-amber-200">
                        <Clock className="h-3 w-3" /> Upcoming Event
                      </span>
                      <h2 className="mt-2 font-display text-xl font-bold sm:text-2xl">
                        {upcomingSale.title}
                      </h2>
                      {upcomingSale.tagline && (
                        <p className="mt-1 text-xs text-white/85">{upcomingSale.tagline}</p>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center gap-3 sm:gap-4">
                      <Countdown
                        targetDate={upcomingSale.startDate}
                        serverNow={serverNow}
                        onComplete={() => refetchSales(true)}
                      />
                      <Link
                        href={`/sale/${upcomingSale.slug}`}
                        className="rounded-full border border-white/25 bg-white/10 px-5 py-2 text-xs font-bold text-white transition hover:bg-white hover:text-[#0B1220]"
                      >
                        Preview Event
                      </Link>
                    </div>
                  </div>
                </div>
              </section>
            )}

            {(saleProducts.length > 0 || offers.length > 0) && (
              <section className="mx-auto max-w-[1320px] px-3 py-5 min-[380px]:px-4 sm:px-8 sm:py-6">
                <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-[#041229] via-[#072659] to-[#0B4392] p-4 text-white shadow-xl sm:rounded-3xl sm:p-8">
                  <div className="pointer-events-none absolute -right-16 -top-16 h-64 w-64 rounded-full bg-[#F45E0C]/20 blur-3xl" />

                  <div className="relative z-10 grid min-w-0 gap-5 lg:grid-cols-[240px_1fr] lg:items-center lg:gap-6">
                    <div className="flex flex-row items-center justify-between gap-3 lg:h-full lg:flex-col lg:items-start lg:justify-between lg:py-2">
                      <div className="min-w-0">
                        <span className="inline-block rounded-full bg-[#F45E0C] px-2.5 py-0.5 font-mono text-[9.5px] font-bold uppercase tracking-widest text-white sm:px-3 sm:py-1 sm:text-[10px]">
                          Active Offers
                        </span>
                        <h2 className="mt-2 font-display text-xl font-bold tracking-tight sm:mt-3 sm:text-2xl lg:text-3xl">
                          Hardware Markdowns
                        </h2>
                        <p className="mt-1 text-xs leading-relaxed text-blue-100/85 sm:mt-1.5">
                          {offers[0]?.title || 'Verified store discounts live now'}
                        </p>
                      </div>
                      <Link
                        href="/offers"
                        className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-white/25 bg-white/10 px-3.5 py-2 text-xs font-semibold text-white transition hover:border-[#F45E0C] hover:bg-[#F45E0C] sm:px-4"
                      >
                        All Offers <ChevronRight className="h-3.5 w-3.5" />
                      </Link>
                    </div>

                    {saleProducts.length > 0 ? (
                      <div className="grid min-w-0 grid-cols-2 gap-2.5 text-slate-900 min-[380px]:gap-3 sm:gap-4 lg:grid-cols-4">
                        {saleProducts.map((p) => (
                          <ProductCard
                            key={p._id}
                            product={p}
                            compact
                            glassy
                            initialWishlisted={wishlistSet.has(p.name)}
                          />
                        ))}
                      </div>
                    ) : (
                      <div className="grid gap-3 sm:grid-cols-2 sm:gap-4">
                        {offers.slice(0, 2).map((o) => (
                          <div
                            key={o._id}
                            className="rounded-2xl border border-white/15 bg-white/10 p-5 backdrop-blur-xs"
                          >
                            <div className="font-display text-base font-bold">{o.title}</div>
                            <div className="mt-1 font-mono text-xl font-bold text-[#F45E0C]">
                              {o.discountPercentage}% OFF
                            </div>
                            <div className="mt-1 text-xs text-blue-100">{o.description}</div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              </section>
            )}
          </>
        )}

        {/* 4. Featured Products Editorial Section */}
        <FeaturedProductsSection
          products={curatedProducts}
          wishlistSet={wishlistSet}
          loading={loading}
        />

        {/* Additional 3D Hardware Experiences (Strictly Supported Categories) */}
        <HardwareLab3DSection categories={categories} products={products} />

        {/* 5. Dedicated Certified Used Laptops Section */}
        <UsedLaptopsSection products={products} wishlistSet={wishlistSet} />

        {/* Brand-Tabbed Category Deep Dive Rows */}
        {categoryShowcases.length > 0 && (
          <div className="py-10">
            {categoryShowcases.map(([catName, catProducts]) => {
              const matchedCategory = categories.find(
                (c) => c.name.toLowerCase() === catName.toLowerCase()
              );
              return (
                <CategoryDeepDiveSection
                  key={catName}
                  categoryName={catName}
                  categoryImageUrl={matchedCategory?.imageUrl}
                  products={catProducts}
                  wishlistSet={wishlistSet}
                />
              );
            })}
          </div>
        )}

        {/* Daily Store Updates Editorial Feed */}
        {updates.length > 0 && (
          <section className="mx-auto max-w-[1320px] px-3 py-10 min-[380px]:px-4 sm:px-8 sm:py-14">
            <div className="mb-6 flex items-end justify-between border-b border-slate-200/80 pb-3.5 sm:mb-8 sm:pb-4">
              <div>
                <div className="inline-flex items-center gap-2 font-mono text-[10px] font-semibold uppercase tracking-[0.2em] text-[#0B4392] sm:text-[11px] sm:tracking-[0.22em]">
                  <Megaphone className="h-3.5 w-3.5 text-[#F45E0C]" />
                  Store Dispatches
                </div>
                <h2 className="mt-1 font-display text-2xl font-bold tracking-tight text-[#0B1220] sm:mt-1.5 sm:text-3xl">
                  Latest Store Updates
                </h2>
              </div>
              <Link
                href="/updates"
                className="inline-flex shrink-0 items-center gap-1 text-xs font-bold text-[#0B4392] hover:text-[#F45E0C]"
              >
                View all <ChevronRight className="h-4 w-4" />
              </Link>
            </div>

            <div className="grid gap-4 sm:gap-5 lg:grid-cols-2">
              {updates[0] && (
                <article className="flex flex-col justify-between rounded-2xl border border-slate-200/90 bg-slate-50/70 p-5 transition hover:border-blue-200 hover:bg-white hover:shadow-md sm:rounded-3xl sm:p-7">
                  <div>
                    <span className="inline-block rounded-full bg-[#0B4392] px-3 py-1 font-mono text-[10px] font-bold uppercase tracking-widest text-white">
                      Latest Announcement
                    </span>
                    <h3 className="mt-3 font-display text-lg font-bold text-[#0B1220] sm:mt-4 sm:text-xl">
                      {updates[0].title}
                    </h3>
                    <p className="mt-2 line-clamp-4 text-xs leading-relaxed text-slate-600 sm:mt-2.5 sm:text-sm">
                      {updates[0].content}
                    </p>
                  </div>
                  <div className="mt-4 font-mono text-xs text-slate-400 sm:mt-5">
                    {formatUpdateDate(updates[0])}
                  </div>
                </article>
              )}

              <div className="space-y-3 sm:space-y-4">
                {updates.slice(1, 3).map((u) => (
                  <article
                    key={u._id}
                    className="rounded-2xl border border-slate-200/90 bg-white p-4 transition hover:border-blue-200 hover:shadow-sm sm:p-6"
                  >
                    <h3 className="font-display text-sm font-bold text-[#F45E0C] sm:text-base">
                      {u.title}
                    </h3>
                    <p className="mt-1 line-clamp-2 text-xs text-slate-600 sm:mt-1.5 sm:text-sm">{u.content}</p>
                    <div className="mt-2 font-mono text-[11px] text-slate-400 sm:mt-2.5">
                      {formatUpdateDate(u)}
                    </div>
                  </article>
                ))}
              </div>
            </div>
          </section>
        )}
      </main>

      <StoreFooter />
    </div>
  );
}
