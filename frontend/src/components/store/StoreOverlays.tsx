'use client';

import { productImage } from '@/lib/productImage';

import { useEffect, useState } from 'react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  ArrowRight,
  Box,
  Check,
  Cpu,
  Heart,
  Image as ImageIcon,
  Loader2,
  Scale,
  ShieldCheck,
  ShoppingCart,
  Star,
  X,
} from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { useStoreUI } from '@/context/StoreUIContext';
import { apiClient, formatApiError } from '@/lib/apiClient';
import { invalidateCache } from '@/lib/quickCache';
import { getEffectivePrice, getPrimaryProductImage } from '@/lib/productUtils';
import { resolveCategory3DMode } from '@/components/store/webgl/modelOptions';
import { CartDrawer } from '@/components/store/CartDrawer';
import type { Product } from '@/types';

const Interactive3DShowcaseCanvas = dynamic(
  () =>
    import('@/components/store/webgl/Interactive3DModels').then(
      (m) => m.Interactive3DShowcaseCanvas
    ),
  { ssr: false }
);

function QuickViewDialog({
  product,
  onClose,
}: {
  product: Product;
  onClose: () => void;
}) {
  const { user } = useAuth();
  const router = useRouter();

  const initialPrimary = Math.max(
    0,
    (product.images || []).findIndex((i) => i.isPrimary)
  );
  const [selectedImg, setSelectedImg] = useState(initialPrimary);
  const [qty, setQty] = useState(1);
  const [adding, setAdding] = useState(false);
  const [addedOk, setAddedOk] = useState(false);
  const [feedback, setFeedback] = useState('');
  const [wishlisted, setWishlisted] = useState(false);
  const [previewMode, setPreviewMode] = useState<'photos' | '3d'>('photos');
  const [explode3D, setExplode3D] = useState(0);
  const mode3D = resolveCategory3DMode(product.category);

  const handleQuickAddToCart = async (productId: string, quantity = 1) => {
    if (!user) {
      onClose();
      router.push(`/login?next=${encodeURIComponent(`/products/${productId}`)}`);
      return;
    }
    if (user.role === 'admin') return;

    setAdding(true);
    setFeedback('');
    try {
      await apiClient.post('/cart', { productId, quantity });
      invalidateCache('cart:');
      window.dispatchEvent(new Event('cc-cart-updated'));
      setAddedOk(true);
      setFeedback('Added to cart!');
      setTimeout(() => setAddedOk(false), 1800);
    } catch (err) {
      setFeedback(formatApiError(err, 'Unable to add item'));
    } finally {
      setAdding(false);
    }
  };

  const handleQuickWishlist = async (productId: string) => {
    if (!user) {
      onClose();
      router.push(`/login?next=${encodeURIComponent(`/products/${productId}`)}`);
      return;
    }
    if (user.role === 'admin') return;
    try {
      const res = await apiClient.post<{ wishlisted: boolean }>(`/wishlist/${productId}`);
      setWishlisted(Boolean(res.data.wishlisted));
      window.dispatchEvent(new Event('cc-wishlist-updated'));
    } catch {
      // Ignore transient errors
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Quick view ${product.name}`}
      onClick={onClose}
      className="fixed inset-0 z-[75] flex items-center justify-center bg-[#040c1b]/75 p-2.5 sm:p-4 backdrop-blur-md"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="animate-cc-fade-up relative grid max-h-[90vh] w-full max-w-4xl overflow-y-auto rounded-2xl sm:rounded-3xl border border-slate-200 bg-white shadow-2xl md:grid-cols-[1fr_1.1fr]"
      >
        <button
          type="button"
          onClick={onClose}
          aria-label="Close quick view"
          className="absolute right-3 top-3 sm:right-4 sm:top-4 z-10 rounded-full border border-slate-200 bg-white p-1.5 sm:p-2 text-slate-500 transition hover:bg-slate-100 hover:text-slate-900"
        >
          <X className="h-4 w-4" />
        </button>

        {/* Left Visual Gallery + Interactive 360° 3D Switcher */}
        <div className="flex flex-col justify-between bg-slate-50 p-4 sm:p-6 lg:p-8">
          <div>
            {mode3D && (
              <div className="mb-3 flex items-center justify-between gap-2">
                <div className="inline-flex rounded-full border border-slate-200 bg-white p-1">
                  <button
                    type="button"
                    onClick={() => setPreviewMode('photos')}
                    className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold transition ${
                      previewMode === 'photos'
                        ? 'bg-[#0B4392] text-white'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    <ImageIcon className="h-3.5 w-3.5" />
                    Photos
                  </button>
                  <button
                    type="button"
                    onClick={() => setPreviewMode('3d')}
                    className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold transition ${
                      previewMode === '3d'
                        ? 'bg-[#F45E0C] text-white'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    <Box className="h-3.5 w-3.5" />
                    360° 3D View
                  </button>
                </div>

                {previewMode === '3d' && (mode3D === 'pc' || mode3D === 'laptop') && (
                  <label className="flex items-center gap-2 font-mono text-[10px] text-slate-600">
                    <span>Explode</span>
                    <input
                      type="range"
                      min={0}
                      max={1}
                      step={0.05}
                      value={explode3D}
                      onChange={(e) => setExplode3D(Number(e.target.value))}
                      className="w-16 accent-[#F45E0C]"
                    />
                  </label>
                )}
              </div>
            )}

            <div
              className={`flex h-64 items-center justify-center overflow-hidden rounded-2xl border sm:h-72 ${
                previewMode === '3d' && mode3D
                  ? 'border-[#0B4392]/30 bg-[#041229]'
                  : 'border-slate-200/80 bg-white p-5'
              }`}
            >
              {previewMode === '3d' && mode3D ? (
                <Interactive3DShowcaseCanvas mode={mode3D} explode={explode3D} />
              ) : product.images?.[selectedImg]?.url ? (
                <img
                  {...productImage(product.images[selectedImg].url, 'detail')}
                  alt={product.name}
                  className="h-full w-full object-contain transition-transform duration-300 hover:scale-105"
                />
              ) : (
                <div className="flex flex-col items-center gap-2 text-slate-400">
                  <Cpu className="h-16 w-16 stroke-[1.4] text-[#0B4392]" />
                  <span className="font-mono text-xs uppercase tracking-widest">
                    {product.category}
                  </span>
                </div>
              )}
            </div>
          </div>

          {previewMode === 'photos' && product.images && product.images.length > 1 && (
            <div className="mt-4 flex gap-2 overflow-x-auto pb-1">
              {product.images.map((img, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => setSelectedImg(idx)}
                  className={`h-14 w-14 shrink-0 overflow-hidden rounded-xl border bg-white p-1.5 transition ${
                    selectedImg === idx
                      ? 'border-[#0B4392] ring-2 ring-[#0B4392]/20'
                      : 'border-slate-200 opacity-75 hover:opacity-100'
                  }`}
                >
                  <img {...productImage(img.url, 'thumb')} loading="lazy" alt="" className="h-full w-full object-contain" />
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Right Hardware Details */}
        <div className="flex flex-col justify-between space-y-5 p-6 sm:p-8">
          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-2 pr-8">
              <span className="rounded-full bg-blue-50 px-2.5 py-0.5 font-mono text-[11px] font-semibold uppercase text-[#0B4392]">
                {product.category}
              </span>
              <span className="rounded-full bg-slate-100 px-2.5 py-0.5 font-mono text-[11px] font-semibold text-slate-600">
                {product.brand}
              </span>
              <span
                className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                  product.stock > 0
                    ? 'bg-emerald-50 text-emerald-700'
                    : 'bg-red-50 text-red-600'
                }`}
              >
                {product.stock > 0 ? `${product.stock} in stock` : 'Out of stock'}
              </span>
            </div>

            <h2 className="font-display text-2xl font-bold tracking-tight text-[#0B1220]">
              {product.name}
            </h2>

            <div className="flex flex-wrap items-baseline gap-3">
              <span className="font-display text-2xl font-bold text-[#0B4392]">
                Rs. {getEffectivePrice(product).toLocaleString()}
              </span>
              {(product.discount || 0) > 0 && (
                <>
                  <span className="font-mono text-sm text-slate-400 line-through">
                    Rs. {(product.price ?? 0).toLocaleString()}
                  </span>
                  <span className="rounded-full bg-[#FFE4D6] px-2.5 py-0.5 text-xs font-bold text-[#F45E0C]">
                    Save {product.discount}%
                  </span>
                </>
              )}
              {(product.averageRating ?? 0) > 0 && (
                <span className="ml-auto inline-flex items-center gap-1 rounded-full bg-amber-50 px-2.5 py-0.5 text-xs font-semibold text-amber-700">
                  <Star className="h-3.5 w-3.5 fill-[#F45E0C] text-[#F45E0C]" />
                  {product.averageRating?.toFixed(1)}
                </span>
              )}
            </div>

            <p className="text-sm leading-relaxed text-slate-600">
              {product.description && product.description.trim().length > 0
                ? product.description
                : `${product.brand} ${product.name} — verified hardware stocked live at Computer Channel with official invoice coverage.`}
            </p>

            {Object.keys(product.specs || {}).length > 0 && (
              <div className="rounded-2xl border border-slate-100 bg-slate-50/80 p-3.5">
                <div className="mb-2 font-mono text-[10px] font-semibold uppercase tracking-widest text-slate-400">
                  Verified Specifications
                </div>
                <div className="grid grid-cols-2 gap-2">
                  {Object.entries(product.specs || {})
                    .filter(([, v]) => v !== undefined && v !== null && String(v).trim() !== '')
                    .slice(0, 8)
                    .map(([k, v]) => (
                      <div key={k} className="rounded-lg border border-slate-100 bg-white px-2.5 py-1.5">
                        <div className="text-[10px] text-slate-400">{k}</div>
                        <div className="truncate text-xs font-semibold text-slate-800">
                          {String(v)}
                        </div>
                      </div>
                    ))}
                </div>
              </div>
            )}

            {feedback && (
              <div
                className={`rounded-xl px-3.5 py-2 text-xs font-semibold ${
                  addedOk ? 'bg-emerald-50 text-emerald-700' : 'bg-red-50 text-red-700'
                }`}
              >
                {feedback}
              </div>
            )}
          </div>

          <div className="space-y-3 border-t border-slate-100 pt-4">
            {user?.role !== 'admin' && (
              <div className="flex flex-wrap items-center gap-2.5">
                <input
                  type="number"
                  min={1}
                  max={Math.max(product.stock, 1)}
                  value={qty}
                  onChange={(e) => setQty(Math.max(1, Number(e.target.value)))}
                  aria-label="Quantity"
                  className="w-18 rounded-xl border border-slate-200 px-3 py-2.5 text-center font-mono text-sm font-semibold focus:border-[#0B4392] focus:outline-none"
                />
                <button
                  type="button"
                  disabled={product.stock <= 0 || adding}
                  onClick={() => handleQuickAddToCart(product._id, qty)}
                  className={`flex flex-1 items-center justify-center gap-2 rounded-xl px-5 py-2.5 text-sm font-bold text-white transition disabled:cursor-not-allowed disabled:opacity-50 ${
                    addedOk ? 'bg-emerald-600' : 'bg-[#F45E0C] hover:bg-[#D94E04]'
                  }`}
                >
                  {adding ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : addedOk ? (
                    <Check className="h-4 w-4" />
                  ) : (
                    <ShoppingCart className="h-4 w-4" />
                  )}
                  <span>
                    {product.stock <= 0
                      ? 'Out of Stock'
                      : addedOk
                        ? 'Added to Cart'
                        : user
                          ? 'Add to Cart'
                          : 'Sign in to Buy'}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => handleQuickWishlist(product._id)}
                  aria-label="Save to wishlist"
                  className={`rounded-xl border p-2.5 transition ${
                    wishlisted
                      ? 'border-red-200 bg-red-50 text-red-500'
                      : 'border-slate-200 text-slate-500 hover:border-red-200 hover:text-red-500'
                  }`}
                >
                  <Heart className={`h-4 w-4 ${wishlisted ? 'fill-red-500' : ''}`} />
                </button>
              </div>
            )}

            <div className="flex items-center justify-between text-xs">
              <span className="inline-flex items-center gap-1.5 text-slate-500">
                <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" />
                Official Invoice &amp; Warranty
              </span>
              <Link
                href={`/products/${product._id}`}
                onClick={onClose}
                className="inline-flex items-center gap-1 font-semibold text-[#0B4392] hover:text-[#F45E0C]"
              >
                Full Product Details <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export function StoreOverlays() {
  const pathname = usePathname();
  const { user } = useAuth();
  const {
    quickViewProduct,
    closeQuickView,
    compareList,
    removeCompare,
    clearCompare,
    compareModalOpen,
    setCompareModalOpen,
    compareNotice,
    cartDrawerOpen,
    closeCartDrawer,
  } = useStoreUI();

  const isAdminRoute = pathname?.startsWith('/admin');

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        closeQuickView();
        setCompareModalOpen(false);
        closeCartDrawer();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [closeQuickView, setCompareModalOpen, closeCartDrawer]);

  if (isAdminRoute) return null;

  const compareSpecKeys = Array.from(
    new Set(
      compareList.flatMap((p) =>
        Object.entries(p.specs || {})
          .filter(([, v]) => v !== undefined && v !== null && String(v).trim() !== '')
          .map(([k]) => k)
      )
    )
  );

  return (
    <>
      <CartDrawer open={cartDrawerOpen} onClose={closeCartDrawer} />
      {quickViewProduct && (
        <QuickViewDialog
          key={quickViewProduct._id}
          product={quickViewProduct}
          onClose={closeQuickView}
        />
      )}

      {/* Floating Comparison Bar */}
      {(compareList.length > 0 || compareNotice) && (
        <div className="fixed bottom-4 left-1/2 z-[65] w-[94%] max-w-3xl -translate-x-1/2 print:hidden">
          {compareNotice && (
            <div className="mb-2 rounded-full bg-[#0B1220] px-4 py-1.5 text-center text-xs font-medium text-white shadow-lg">
              {compareNotice}
            </div>
          )}
          {compareList.length > 0 && (
            <div className="animate-cc-fade-up flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-white/15 bg-[#041229]/95 px-4 py-3 text-white shadow-[0_20px_50px_rgba(4,18,41,0.45)] backdrop-blur-xl">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1.5 font-mono text-xs font-semibold uppercase tracking-wider text-[#F45E0C]">
                  <Scale className="h-3.5 w-3.5" />
                  Compare ({compareList.length}/3)
                </span>
                <div className="flex flex-wrap items-center gap-1.5">
                  {compareList.map((item) => (
                    <span
                      key={item._id}
                      className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/10 px-2.5 py-1 text-xs"
                    >
                      <span className="max-w-[120px] truncate">{item.name}</span>
                      <button
                        type="button"
                        onClick={() => removeCompare(item._id)}
                        aria-label={`Remove ${item.name} from compare`}
                        className="text-slate-300 hover:text-white"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </span>
                  ))}
                </div>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={clearCompare}
                  className="rounded-full px-3 py-1.5 text-xs font-medium text-slate-300 hover:text-white"
                >
                  Clear
                </button>
                <button
                  type="button"
                  disabled={compareList.length < 2}
                  onClick={() => setCompareModalOpen(true)}
                  className="rounded-full bg-[#F45E0C] px-4 py-1.5 text-xs font-bold text-white transition hover:bg-[#D94E04] disabled:cursor-not-allowed disabled:opacity-45"
                >
                  {compareList.length < 2 ? 'Select 1 more' : 'Compare Now'}
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Side-by-Side Comparison Matrix Modal */}
      {compareModalOpen && compareList.length >= 2 && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Product Comparison"
          onClick={() => setCompareModalOpen(false)}
          className="fixed inset-0 z-[80] flex items-center justify-center bg-[#040c1b]/80 p-2.5 sm:p-4 backdrop-blur-md"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="animate-cc-fade-up max-h-[90vh] w-full max-w-5xl overflow-auto rounded-2xl sm:rounded-3xl border border-slate-200 bg-white p-4 shadow-2xl sm:p-6 lg:p-8"
          >
            <div className="mb-6 flex items-center justify-between border-b border-slate-100 pb-4">
              <div>
                <div className="font-mono text-[11px] font-semibold uppercase tracking-widest text-[#F45E0C]">
                  Side-by-Side Hardware Matrix
                </div>
                <h2 className="font-display text-2xl font-bold text-[#0B1220]">
                  Product Comparison
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setCompareModalOpen(false)}
                aria-label="Close comparison"
                className="rounded-full border border-slate-200 p-2 text-slate-500 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full min-w-[600px] border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200">
                    <th className="w-44 py-3 pr-4 font-mono text-xs uppercase tracking-wider text-slate-400">
                      Attribute
                    </th>
                    {compareList.map((p) => {
                      const img = getPrimaryProductImage(p);
                      return (
                        <th key={p._id} className="min-w-[180px] px-3 pb-4 align-top">
                          <div className="flex flex-col gap-2">
                            <div className="flex h-28 items-center justify-center rounded-xl border border-slate-100 bg-slate-50 p-3">
                              {img ? (
                                <img
                                  {...productImage(img, 'thumb')} loading="lazy"
                                  alt={p.name}
                                  className="h-full w-full object-contain"
                                />
                              ) : (
                                <Cpu className="h-9 w-9 text-[#0B4392]" />
                              )}
                            </div>
                            <Link
                              href={`/products/${p._id}`}
                              onClick={() => setCompareModalOpen(false)}
                              className="font-display text-sm font-bold text-[#0B1220] hover:text-[#0B4392]"
                            >
                              {p.name}
                            </Link>
                          </div>
                        </th>
                      );
                    })}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  <tr>
                    <td className="py-3 pr-4 font-mono text-xs text-slate-500">Brand</td>
                    {compareList.map((p) => (
                      <td key={p._id} className="px-3 py-3 font-semibold text-slate-800">
                        {p.brand}
                      </td>
                    ))}
                  </tr>
                  <tr>
                    <td className="py-3 pr-4 font-mono text-xs text-slate-500">Category</td>
                    {compareList.map((p) => (
                      <td key={p._id} className="px-3 py-3 text-slate-700">
                        {p.category}
                      </td>
                    ))}
                  </tr>
                  <tr>
                    <td className="py-3 pr-4 font-mono text-xs text-slate-500">Price</td>
                    {compareList.map((p) => (
                      <td key={p._id} className="px-3 py-3">
                        <div className="font-display text-base font-bold text-[#0B4392]">
                          Rs. {getEffectivePrice(p).toLocaleString()}
                        </div>
                        {(p.discount || 0) > 0 && (
                          <div className="font-mono text-xs text-slate-400 line-through">
                            Rs. {(p.price ?? 0).toLocaleString()} (-{p.discount}%)
                          </div>
                        )}
                      </td>
                    ))}
                  </tr>
                  <tr>
                    <td className="py-3 pr-4 font-mono text-xs text-slate-500">Availability</td>
                    {compareList.map((p) => (
                      <td key={p._id} className="px-3 py-3">
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                            p.stock > 0
                              ? 'bg-emerald-50 text-emerald-700'
                              : 'bg-red-50 text-red-600'
                          }`}
                        >
                          {p.stock > 0 ? `${p.stock} in stock` : 'Out of stock'}
                        </span>
                      </td>
                    ))}
                  </tr>
                  {compareSpecKeys.map((specKey) => (
                    <tr key={specKey}>
                      <td className="py-3 pr-4 font-mono text-xs text-slate-500">{specKey}</td>
                      {compareList.map((p) => {
                        const val = p.specs?.[specKey];
                        return (
                          <td key={p._id} className="px-3 py-3 text-slate-800">
                            {val !== undefined && val !== null && String(val).trim() !== ''
                              ? String(val)
                              : '—'}
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                  {user?.role !== 'admin' && (
                    <tr>
                      <td className="py-4 pr-4" />
                      {compareList.map((p) => (
                        <td key={p._id} className="px-3 py-4">
                          <Link
                            href={`/products/${p._id}`}
                            onClick={() => setCompareModalOpen(false)}
                            className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-[#0B4392] px-4 py-2 text-xs font-semibold text-white transition hover:bg-[#F45E0C]"
                          >
                            View &amp; Buy <ArrowRight className="h-3.5 w-3.5" />
                          </Link>
                        </td>
                      ))}
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
