'use client';

import { productImage } from '@/lib/productImage';

import { useState } from 'react';
import Link from 'next/link';
import {
  ArrowRight,
  Check,
  ChevronRight,
  Cpu,
  Eye,
  Loader2,
  Scale,
  ShoppingCart,
  Sparkles,
} from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { useStoreUI } from '@/context/StoreUIContext';
import { apiClient, formatApiError } from '@/lib/apiClient';
import { invalidateCache } from '@/lib/quickCache';
import { getEffectivePrice } from '@/lib/productUtils';
import { ProductCard } from '@/components/store/ProductCard';
import type { Product } from '@/types';
import { useRouter } from 'next/navigation';

interface FeaturedProductsSectionProps {
  products: Product[];
  wishlistSet: Set<string>;
  loading: boolean;
}

export function FeaturedProductsSection({
  products,
  wishlistSet,
  loading,
}: FeaturedProductsSectionProps) {
  const { user } = useAuth();
  const { openQuickView, toggleCompare, isComparing } = useStoreUI();
  const router = useRouter();

  const [spotlightImgIdx, setSpotlightImgIdx] = useState(0);
  const [addingSpotlight, setAddingSpotlight] = useState(false);
  const [addedSpotlight, setAddedSpotlight] = useState(false);
  const [spotlightErr, setSpotlightErr] = useState('');

  const spotlight = products[0] || null;
  const gridProducts = products.slice(1, 9);

  const handleSpotlightAddToCart = async () => {
    if (!spotlight) return;
    if (!user) {
      router.push(`/login?next=${encodeURIComponent(`/products/${spotlight._id}`)}`);
      return;
    }
    if (user.role === 'admin') return;

    setAddingSpotlight(true);
    setSpotlightErr('');
    try {
      await apiClient.post('/cart', { productId: spotlight._id, quantity: 1 });
      invalidateCache('cart:');
      window.dispatchEvent(new Event('cc-cart-updated'));
      setAddedSpotlight(true);
      setTimeout(() => setAddedSpotlight(false), 1800);
    } catch (err) {
      setSpotlightErr(formatApiError(err, 'Failed to add'));
    } finally {
      setAddingSpotlight(false);
    }
  };

  const spotlightSpecs = spotlight
    ? Object.entries(spotlight.specs || {})
        .filter(([, v]) => v !== undefined && v !== null && String(v).trim() !== '')
        .slice(0, 6)
    : [];

  return (
    <section className="mx-auto max-w-[1320px] px-3 py-10 min-[380px]:px-4 sm:px-8 sm:py-16 lg:py-20">
      <div className="mb-6 flex flex-wrap items-end justify-between gap-3 border-b border-slate-200/80 pb-4 sm:mb-10 sm:gap-4 sm:pb-5">
        <div>
          <div className="inline-flex items-center gap-2 font-mono text-[10px] font-semibold uppercase tracking-[0.2em] text-[#0B4392] sm:text-[11px] sm:tracking-[0.22em]">
            <Sparkles className="h-3.5 w-3.5 text-[#F45E0C]" />
            Curated Hardware
          </div>
          <h2 className="mt-1.5 font-display text-2xl font-bold tracking-tight text-[#0B1220] sm:mt-2 sm:text-3xl lg:text-4xl">
            Featured Products
          </h2>
        </div>

        <Link
          href="/products"
          className="inline-flex items-center gap-1.5 text-xs font-bold text-[#0B4392] transition hover:text-[#F45E0C]"
        >
          Browse Full Catalog <ChevronRight className="h-4 w-4" />
        </Link>
      </div>

      {loading ? (
        <div className="grid grid-cols-2 gap-2.5 min-[380px]:gap-3 sm:gap-5 lg:grid-cols-4">
          {[1, 2, 3, 4].map((n) => (
            <div key={n} className="h-60 sm:h-80 animate-pulse rounded-xl sm:rounded-2xl bg-slate-100" />
          ))}
        </div>
      ) : products.length === 0 ? (
        <div className="rounded-3xl border border-dashed border-slate-200 bg-slate-50/70 p-10 text-center text-sm text-slate-500 sm:p-12">
          No products are listed right now.{' '}
          <Link href="/location" className="font-semibold text-[#0B4392] underline">Contact the store</Link> for availability.
        </div>
      ) : (
        <div className="space-y-6 sm:space-y-8">
          {/* Editorial Spotlight Card */}
          {spotlight && (
            <div className="grid min-w-0 overflow-hidden rounded-2xl border border-slate-200/90 bg-gradient-to-br from-white via-slate-50/80 to-blue-50/40 shadow-[0_14px_42px_rgba(11,18,32,0.06)] sm:rounded-3xl lg:grid-cols-[1fr_1.1fr]">
              {/* Image Stage */}
              <div className="relative flex min-w-0 flex-col justify-between border-b border-slate-100 bg-white p-4 sm:p-8 lg:border-r lg:border-b-0 lg:p-10">
                <div className="flex items-center justify-between gap-2">
                  <span className="rounded-full bg-[#041229] px-2.5 py-1 font-mono text-[9.5px] font-bold uppercase tracking-widest text-white sm:px-3 sm:text-[10px]">
                    Flagship Spotlight
                  </span>
                  {(spotlight.discount || 0) > 0 && (
                    <span className="rounded-full bg-[#F45E0C] px-2.5 py-1 font-mono text-[11px] font-bold text-white sm:px-3 sm:text-xs">
                      Save {spotlight.discount}%
                    </span>
                  )}
                </div>

                <Link
                  href={`/products/${spotlight._id}`}
                  className="my-4 flex h-40 items-center justify-center sm:my-6 sm:h-64 lg:h-72"
                >
                  {spotlight.images?.[spotlightImgIdx]?.url || spotlight.images?.[0]?.url ? (
                    <img
                      {...productImage(spotlight.images[spotlightImgIdx]?.url || spotlight.images[0].url, 'detail')}
                      alt={spotlight.name}
                      className="h-full w-full object-contain transition-transform duration-500 hover:scale-105"
                    />
                  ) : (
                    <div className="flex flex-col items-center gap-2 text-slate-300">
                      <Cpu className="h-16 w-16 text-[#0B4392]" />
                      <span className="font-mono text-xs uppercase text-slate-400">
                        {spotlight.category}
                      </span>
                    </div>
                  )}
                </Link>

                {spotlight.images && spotlight.images.length > 1 && (
                  <div className="flex justify-center gap-2">
                    {spotlight.images.map((img, idx) => (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => setSpotlightImgIdx(idx)}
                        className={`h-12 w-12 overflow-hidden rounded-xl border p-1 transition ${
                          spotlightImgIdx === idx
                            ? 'border-[#0B4392] ring-2 ring-[#0B4392]/20'
                            : 'border-slate-200 opacity-70 hover:opacity-100'
                        }`}
                      >
                        <img {...productImage(img.url, 'thumb')} loading="lazy" alt="" className="h-full w-full object-contain" />
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* Editorial Specs & Controls */}
              <div className="flex min-w-0 flex-col justify-between p-4 sm:p-8 lg:p-10">
                <div className="space-y-3 sm:space-y-4">
                  <div className="flex flex-wrap items-center gap-2 font-mono text-[11px] uppercase tracking-wider text-[#0B4392] sm:text-xs">
                    <span>{spotlight.brand}</span>
                    <span className="text-slate-300">/</span>
                    <span>{spotlight.category}</span>
                    <span className="ml-auto rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold normal-case text-emerald-700">
                      {spotlight.stock > 0 ? `${spotlight.stock} in stock` : 'Out of stock'}
                    </span>
                  </div>

                  <Link href={`/products/${spotlight._id}`} className="block">
                    <h3 className="font-display text-xl font-bold tracking-tight text-[#0B1220] transition-colors hover:text-[#0B4392] sm:text-2xl lg:text-3xl">
                      {spotlight.name}
                    </h3>
                  </Link>

                  <p className="line-clamp-3 text-xs leading-relaxed text-slate-600 sm:line-clamp-none sm:text-sm">
                    {spotlight.description && spotlight.description.trim().length > 0
                      ? spotlight.description
                      : `${spotlight.brand} ${spotlight.name} — verified hardware stocked live at Computer Channel with official invoice and warranty coverage.`}
                  </p>

                  {spotlightSpecs.length > 0 && (
                    <div className="grid grid-cols-2 gap-2 pt-1 sm:grid-cols-3 sm:gap-2.5">
                      {spotlightSpecs.map(([k, v]) => (
                        <div
                          key={k}
                          className="rounded-xl border border-slate-200/80 bg-white px-2.5 py-1.5 sm:px-3 sm:py-2"
                        >
                          <div className="truncate font-mono text-[9.5px] uppercase tracking-wider text-slate-400 sm:text-[10px]">
                            {k}
                          </div>
                          <div className="mt-0.5 truncate text-[11px] font-bold text-[#0B1220] sm:text-xs">
                            {String(v)}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-slate-200/80 pt-4 sm:mt-8 sm:gap-4 sm:pt-6">
                  <div>
                    {(spotlight.discount || 0) > 0 && (
                      <div className="font-mono text-xs text-slate-400 line-through">
                        Rs. {(spotlight.price ?? 0).toLocaleString()}
                      </div>
                    )}
                    <div className="font-display text-2xl font-bold tracking-tight text-[#0B1220] sm:text-3xl">
                      Rs. {getEffectivePrice(spotlight).toLocaleString()}
                    </div>
                    {spotlightErr && (
                      <div className="mt-1 text-xs font-semibold text-red-600">{spotlightErr}</div>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => openQuickView(spotlight)}
                      className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 text-xs font-semibold text-slate-700 transition hover:border-[#0B4392] hover:text-[#0B4392] sm:h-11 sm:px-4"
                    >
                      <Eye className="h-4 w-4" /> Quick View
                    </button>

                    <button
                      type="button"
                      onClick={() => toggleCompare(spotlight)}
                      className={`inline-flex h-10 items-center gap-1.5 rounded-xl border px-3.5 text-xs font-semibold transition sm:h-11 sm:px-4 ${
                        isComparing(spotlight._id)
                          ? 'border-[#0B4392] bg-[#0B4392] text-white'
                          : 'border-slate-200 bg-white text-slate-700 hover:border-[#0B4392] hover:text-[#0B4392]'
                      }`}
                    >
                      <Scale className="h-4 w-4" />
                      {isComparing(spotlight._id) ? 'Comparing' : 'Compare'}
                    </button>

                    {user?.role !== 'admin' ? (
                      <button
                        type="button"
                        disabled={spotlight.stock <= 0 || addingSpotlight}
                        onClick={handleSpotlightAddToCart}
                        className={`inline-flex h-10 items-center gap-2 rounded-xl px-5 text-xs font-bold text-white shadow-sm transition disabled:cursor-not-allowed disabled:opacity-50 sm:h-11 sm:px-6 ${
                          addedSpotlight
                            ? 'bg-emerald-600'
                            : 'bg-[#F45E0C] hover:bg-[#D94E04]'
                        }`}
                      >
                        {addingSpotlight ? (
                          <Loader2 className="h-4 w-4 animate-spin" />
                        ) : addedSpotlight ? (
                          <Check className="h-4 w-4" />
                        ) : (
                          <ShoppingCart className="h-4 w-4" />
                        )}
                        <span>
                          {spotlight.stock <= 0
                            ? 'Unavailable'
                            : addedSpotlight
                              ? 'Added to Cart'
                              : 'Add to Cart'}
                        </span>
                      </button>
                    ) : (
                      <Link
                        href={`/products/${spotlight._id}`}
                        className="inline-flex h-11 items-center gap-2 rounded-xl bg-[#0B4392] px-5 text-xs font-bold text-white"
                      >
                        Inspect <ArrowRight className="h-4 w-4" />
                      </Link>
                    )}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Grid of Featured Products */}
          {gridProducts.length > 0 && (
            <div className="grid grid-cols-2 gap-2.5 min-[380px]:gap-3 sm:gap-5 lg:grid-cols-4">
              {gridProducts.map((p) => (
                <ProductCard
                  key={p._id}
                  product={p}
                  initialWishlisted={wishlistSet.has(p.name)}
                />
              ))}
            </div>
          )}
        </div>
      )}
    </section>
  );
}
