'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { ArrowRight, Clock, Flame, ShoppingBag } from 'lucide-react';
import { StoreNavbar } from '@/components/store/StoreNavbar';
import { StoreFooter } from '@/components/store/StoreFooter';
import { ProductCard } from '@/components/store/ProductCard';
import { Countdown } from '@/components/store/sale/Countdown';
import { useActiveSales } from '@/hooks/useActiveSales';
import { apiClient } from '@/lib/apiClient';
import type { SaleDetailResponse } from '@/types';

export function SaleEventClient({ slug }: { slug: string }) {
  const { primaryLive } = useActiveSales();

  const [data, setData] = useState<SaleDetailResponse | null>(null);
  const [notFound, setNotFound] = useState(false);
  const [loading, setLoading] = useState(true);
  const [category, setCategory] = useState('');
  const [sort, setSort] = useState('discount');
  const [page, setPage] = useState(1);
  const [showStickyBar, setShowStickyBar] = useState(false);

  const loadSale = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiClient.get<SaleDetailResponse>(`/sales/${slug}`, {
        params: { category, sort, page, limit: 12 },
      });
      setData(res.data);
      setNotFound(false);
    } catch {
      setNotFound(true);
    } finally {
      setLoading(false);
    }
  }, [slug, category, sort, page]);

  useEffect(() => {
    Promise.resolve().then(() => loadSale());
  }, [loadSale]);

  useEffect(() => {
    const onScroll = () => {
      setShowStickyBar(window.scrollY > 280);
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  const event = data?.event;
  const themeColor = event?.themeColor || '#ff6a00';

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900">
      <StoreNavbar />

      {/* Sticky Mini Countdown Bar when scrolled on live sale */}
      {showStickyBar && event?.status === 'live' && (
        <div
          className="sticky top-[65px] z-30 border-b border-white/15 px-4 py-2 text-white shadow-md"
          style={{
            background: `linear-gradient(90deg, #041229, ${themeColor})`,
          }}
        >
          <div className="mx-auto flex max-w-[1224px] items-center justify-between gap-3 text-xs sm:text-sm">
            <div className="flex items-center gap-2 font-bold truncate">
              <Flame className="h-4 w-4 shrink-0 text-amber-300" />
              <span className="truncate">{event.title}</span>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <span className="hidden sm:inline text-white/80">Ends in</span>
              <Countdown
                targetDate={event.endDate}
                serverNow={data?.serverNow}
                compact
                onComplete={loadSale}
              />
            </div>
          </div>
        </div>
      )}

      <main className="flex-1">
        {loading && !data ? (
          <div className="mx-auto max-w-[1224px] px-3 py-8 sm:px-6 sm:py-10 space-y-6">
            <div className="h-48 sm:h-56 animate-pulse rounded-2xl bg-slate-200" />
            <div className="grid grid-cols-2 gap-2.5 min-[380px]:gap-3 sm:gap-4 lg:grid-cols-4">
              {[1, 2, 3, 4].map((n) => (
                <div key={n} className="h-56 sm:h-72 animate-pulse rounded-xl sm:rounded-2xl bg-slate-200" />
              ))}
            </div>
          </div>
        ) : notFound || !event ? (
          <div className="mx-auto max-w-xl px-4 py-20 text-center">
            <h1 className="text-3xl font-extrabold text-slate-900">Sale Not Found</h1>
            <p className="mt-2 text-sm text-slate-500">
              This sale event does not exist or may have been removed.
            </p>
            <Link
              href="/products"
              className="mt-6 inline-flex items-center gap-2 rounded-xl bg-[#0B4392] px-6 py-3 text-sm font-semibold text-white hover:bg-[#093575]"
            >
              Browse All Products
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        ) : (
          <>
            {/* Hero Banner */}
            <section
              className="relative overflow-hidden py-10 sm:py-14 text-white"
              style={{
                background: `linear-gradient(135deg, #041229 0%, ${themeColor} 100%)`,
              }}
            >
              {event.bannerImage && (
                <img
                  src={event.bannerImage}
                  alt={event.title}
                  className="absolute inset-0 h-full w-full object-cover opacity-30"
                />
              )}
              <div className="relative z-10 mx-auto flex max-w-[1224px] flex-col gap-6 px-4 sm:px-6 md:flex-row md:items-center md:justify-between">
                <div className="max-w-2xl space-y-3">
                  <span className="inline-block rounded-full border border-white/25 bg-white/15 px-3.5 py-1 text-xs font-extrabold uppercase tracking-wider backdrop-blur-md">
                    {event.badgeText || 'SALE'}
                  </span>
                  <h1 className="text-3xl sm:text-5xl font-extrabold tracking-tight">
                    {event.title}
                  </h1>
                  {event.tagline && (
                    <p className="text-base sm:text-lg text-white/90">{event.tagline}</p>
                  )}
                </div>

                {event.status === 'live' && (
                  <div className="space-y-2 rounded-2xl border border-white/20 bg-black/25 p-4 backdrop-blur-md">
                    <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-amber-200">
                      <Clock className="h-3.5 w-3.5" />
                      Sale Ends In
                    </div>
                    <Countdown
                      targetDate={event.endDate}
                      serverNow={data?.serverNow}
                      onComplete={loadSale}
                    />
                  </div>
                )}

                {event.status === 'scheduled' && (
                  <div className="space-y-2 rounded-2xl border border-white/20 bg-black/25 p-4 backdrop-blur-md">
                    <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-sky-200">
                      <Clock className="h-3.5 w-3.5" />
                      Starts In
                    </div>
                    <Countdown
                      targetDate={event.startDate}
                      serverNow={data?.serverNow}
                      onComplete={loadSale}
                    />
                  </div>
                )}
              </div>
            </section>

            {/* Body by State */}
            <section className="mx-auto max-w-[1224px] px-4 py-8 sm:px-6">
              {event.status === 'scheduled' ? (
                <div className="rounded-2xl border border-blue-200 bg-white p-10 text-center shadow-xs">
                  <Clock className="mx-auto h-10 w-10 text-[#0B4392]" />
                  <h2 className="mt-3 text-xl font-bold text-slate-900">
                    {event.title} is starting soon!
                  </h2>
                  <p className="mt-1 text-sm text-slate-500">
                    Deals will unlock automatically as soon as the countdown reaches zero.
                  </p>
                  <Link
                    href="/products"
                    className="mt-5 inline-flex items-center gap-2 rounded-xl bg-[#0B4392] px-5 py-2.5 text-xs font-semibold text-white hover:bg-[#093575]"
                  >
                    Browse Regular Catalog
                  </Link>
                </div>
              ) : event.status === 'ended' || event.status === 'paused' ? (
                <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center shadow-xs">
                  <ShoppingBag className="mx-auto h-10 w-10 text-slate-300" />
                  <h2 className="mt-3 text-xl font-bold text-slate-900">
                    {event.status === 'paused'
                      ? `${event.title} is temporarily paused`
                      : 'This sale has ended'}
                  </h2>
                  <p className="mt-1 text-sm text-slate-500">
                    Explore our full hardware catalog or check out active deals.
                  </p>
                  <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
                    <Link
                      href="/products"
                      className="rounded-xl bg-[#0B4392] px-5 py-2.5 text-xs font-semibold text-white hover:bg-[#093575]"
                    >
                      Browse All Products
                    </Link>
                    {primaryLive && primaryLive.slug !== event.slug && (
                      <Link
                        href={`/sale/${primaryLive.slug}`}
                        className="rounded-xl bg-[#F45E0C] px-5 py-2.5 text-xs font-semibold text-white hover:bg-[#D94E04]"
                      >
                        Shop {primaryLive.title}
                      </Link>
                    )}
                  </div>
                </div>
              ) : (
                <div className="space-y-6">
                  {/* Category Chips + Sort */}
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setCategory('');
                          setPage(1);
                        }}
                        className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
                          category === ''
                            ? 'bg-[#0B4392] text-white'
                            : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-100'
                        }`}
                      >
                        All Categories
                      </button>
                      {(data?.categories || []).map((cat) => (
                        <button
                          key={cat.name}
                          type="button"
                          onClick={() => {
                            setCategory(cat.name);
                            setPage(1);
                          }}
                          className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
                            category === cat.name
                              ? 'bg-[#0B4392] text-white'
                              : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-100'
                          }`}
                        >
                          {cat.name} ({cat.count})
                        </button>
                      ))}
                    </div>

                    <select
                      value={sort}
                      onChange={(e) => {
                        setSort(e.target.value);
                        setPage(1);
                      }}
                      className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700"
                    >
                      <option value="discount">Sort: Biggest discount</option>
                      <option value="price_asc">Price: low to high</option>
                      <option value="price_desc">Price: high to low</option>
                      <option value="almost_sold_out">Almost sold out</option>
                      <option value="newest">Newest</option>
                    </select>
                  </div>

                  {/* Product Grid */}
                  {(data?.products || []).length === 0 ? (
                    <div className="rounded-2xl border border-dashed border-slate-200 bg-white p-12 text-center text-sm text-slate-500">
                      No sale products match this category.
                    </div>
                  ) : (
                    <>
                      <div className="grid grid-cols-2 gap-2.5 min-[380px]:gap-3 sm:gap-4 lg:grid-cols-4">
                        {(data?.products || []).map((p) => (
                          <ProductCard key={p._id} product={p} showSaleProgress />
                        ))}
                      </div>

                      {data && data.pagination.pages > 1 && (
                        <div className="flex items-center justify-center gap-2 pt-4">
                          <button
                            type="button"
                            disabled={page <= 1}
                            onClick={() => setPage((p) => Math.max(1, p - 1))}
                            className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold disabled:opacity-40"
                          >
                            Previous
                          </button>
                          <span className="text-xs font-medium text-slate-600">
                            Page {page} of {data.pagination.pages}
                          </span>
                          <button
                            type="button"
                            disabled={page >= data.pagination.pages}
                            onClick={() =>
                              setPage((p) => Math.min(data.pagination.pages, p + 1))
                            }
                            className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold disabled:opacity-40"
                          >
                            Next
                          </button>
                        </div>
                      )}
                    </>
                  )}
                </div>
              )}
            </section>
          </>
        )}
      </main>

      <StoreFooter />
    </div>
  );
}
