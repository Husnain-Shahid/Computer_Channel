'use client';

import { productImage } from '@/lib/productImage';

import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import {
  Award,
  BatteryCharging,
  Box,
  Check,
  Cpu,
  HardDrive,
  Heart,
  Image as ImageIcon,
  Loader2,
  Maximize2,
  Monitor,
  Palette,
  Pencil,
  Scale,
  ShieldCheck,
  ShoppingCart,
  Sparkles,
  Star,
  Tag,
  Trash2,
  Truck,
  X,
} from 'lucide-react';
import { StoreNavbar } from '@/components/store/StoreNavbar';
import { StoreFooter } from '@/components/store/StoreFooter';
import { ProductCard } from '@/components/store/ProductCard';
import { Countdown } from '@/components/store/sale/Countdown';
import { MagneticButton } from '@/components/store/ui/MagneticButton';
import { useAuth } from '@/context/AuthContext';
import { useStoreUI } from '@/context/StoreUIContext';
import { apiClient, formatApiError } from '@/lib/apiClient';
import { invalidateCache } from '@/lib/quickCache';
import {
  extractVerifiedUsedDetails,
  getEffectivePrice,
  getSpecEntry,
  isUsedLaptopProduct,
} from '@/lib/productUtils';
import { resolveCategory3DMode } from '@/components/store/webgl/modelOptions';
import type { Product, Review } from '@/types';

const Interactive3DShowcaseCanvas = dynamic(
  () =>
    import('@/components/store/webgl/Interactive3DModels').then(
      (m) => m.Interactive3DShowcaseCanvas
    ),
  { ssr: false }
);

interface ProductDetailClientProps {
  initialProduct?: Product | null;
  initialReviews?: Review[];
  initialRelated?: Product[];
}

export function ProductDetailClient({
  initialProduct = null,
  initialReviews = [],
  initialRelated = [],
}: ProductDetailClientProps) {
  const { id } = useParams<{ id: string }>();
  const { user } = useAuth();
  const { toggleCompare, isComparing } = useStoreUI();
  const router = useRouter();

  const [product, setProduct] = useState<Product | null>(initialProduct);
  const [relatedProducts, setRelatedProducts] = useState<Product[]>(initialRelated);
  const [reviews, setReviews] = useState<Review[]>(initialReviews);
  const [selectedImage, setSelectedImage] = useState(() => {
    if (!initialProduct?.images) return 0;
    return Math.max(
      0,
      initialProduct.images.findIndex((img) => img.isPrimary)
    );
  });
  const [viewMode, setViewMode] = useState<'gallery' | '3d'>('gallery');
  const [explode3D, setExplode3D] = useState(0);
  const [zoomActive, setZoomActive] = useState(false);
  const [zoomOrigin, setZoomOrigin] = useState({ x: 50, y: 50 });
  const [lightboxOpen, setLightboxOpen] = useState(false);

  const [qty, setQty] = useState(1);
  const [adding, setAdding] = useState(false);
  const [addedOk, setAddedOk] = useState(false);
  const [wishlisted, setWishlisted] = useState(false);
  const [showStickyBar, setShowStickyBar] = useState(false);

  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState('');
  const [editingReviewId, setEditingReviewId] = useState<string | null>(null);
  const [editRating, setEditRating] = useState(5);
  const [editComment, setEditComment] = useState('');

  const [loading, setLoading] = useState(!initialProduct);
  const [statusMsg, setStatusMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  const buySectionRef = useRef<HTMLDivElement | null>(null);

  const loadReviews = async () => {
    const revRes = await apiClient.get<{ reviews: Review[] }>(`/reviews/product/${id}`);
    setReviews(revRes.data.reviews || []);
  };

  useEffect(() => {
    let active = true;
    if (initialProduct && initialProduct._id === id) {
      return;
    }
    Promise.all([
      apiClient.get<{ product: Product }>(`/products/${id}`),
      apiClient.get<{ reviews: Review[] }>(`/reviews/product/${id}`),
    ])
      .then(([pRes, rRes]) => {
        if (!active) return;
        const p = pRes.data.product;
        setProduct(p);
        setReviews(rRes.data.reviews || []);
        if (p?.images?.length) {
          const pri = p.images.findIndex((i) => i.isPrimary);
          setSelectedImage(Math.max(0, pri));
        }
      })
      .catch((err) => {
        if (active) setErrorMsg(formatApiError(err, 'Failed to load product'));
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [id, initialProduct]);

  // Load related products in same category when not SSR-provided
  useEffect(() => {
    if (!product?.category || initialRelated.length > 0) return;
    let active = true;
    apiClient
      .get<{ products: Product[] }>('/products', {
        params: { category: product.category, limit: 8 },
      })
      .then((res) => {
        if (!active) return;
        const others = (res.data.products || []).filter((p) => p._id !== product._id);
        setRelatedProducts(others.slice(0, 4));
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [product?._id, product?.category, initialRelated.length]);

  // Observe main buy section to show sticky purchase bar when scrolled down
  useEffect(() => {
    const el = buySectionRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;
    const obs = new IntersectionObserver(
      ([entry]) => {
        setShowStickyBar(!entry.isIntersecting && window.scrollY > 220);
      },
      { threshold: 0.1 }
    );
    obs.observe(el);
    return () => obs.disconnect();
  }, [product]);

  // Sync initial wishlist state if logged in as customer
  useEffect(() => {
    if (user?.role !== 'customer' || !product?.name) return;
    apiClient
      .get<{ items: Array<{ productName: string }> }>('/wishlist')
      .then((res) => {
        const found = (res.data.items || []).some((i) => i.productName === product.name);
        setWishlisted(found);
      })
      .catch(() => {});
  }, [user, product?.name]);

  const handleAddToCart = async () => {
    setErrorMsg('');
    setStatusMsg('');
    if (!user) {
      router.push(`/login?next=${encodeURIComponent(`/products/${id}`)}`);
      return;
    }
    if (!product) return;

    setAdding(true);
    try {
      await apiClient.post('/cart', { productId: product._id, quantity: Number(qty) });
      invalidateCache('cart:');
      window.dispatchEvent(new Event('cc-cart-updated'));
      setAddedOk(true);
      setStatusMsg('Added to your shopping cart!');
      setTimeout(() => setAddedOk(false), 1800);
    } catch (err) {
      setErrorMsg(formatApiError(err));
    } finally {
      setAdding(false);
    }
  };

  const handleToggleWishlist = async () => {
    if (!user) {
      router.push(`/login?next=${encodeURIComponent(`/products/${id}`)}`);
      return;
    }
    if (user.role === 'admin' || !product) return;
    try {
      const res = await apiClient.post<{ wishlisted: boolean }>(`/wishlist/${product._id}`);
      setWishlisted(Boolean(res.data.wishlisted));
      window.dispatchEvent(new Event('cc-wishlist-updated'));
    } catch {
      // Ignore
    }
  };

  const handleCreateReview = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!product) return;
    setErrorMsg('');
    setStatusMsg('');
    try {
      await apiClient.post('/reviews', {
        productId: product._id,
        rating: Number(rating),
        comment: comment.trim(),
      });
      setComment('');
      setStatusMsg('Review submitted and awaiting admin approval.');
    } catch (err) {
      setErrorMsg(formatApiError(err));
    }
  };

  const handleSaveEdit = async (reviewId: string) => {
    setErrorMsg('');
    try {
      await apiClient.put(`/reviews/${reviewId}`, {
        rating: Number(editRating),
        comment: editComment.trim(),
      });
      setEditingReviewId(null);
      await loadReviews();
      setStatusMsg('Review updated.');
    } catch (err) {
      setErrorMsg(formatApiError(err));
    }
  };

  const handleDeleteReview = async (reviewId: string) => {
    setErrorMsg('');
    try {
      await apiClient.delete(`/reviews/${reviewId}`);
      await loadReviews();
      setStatusMsg('Review deleted.');
    } catch (err) {
      setErrorMsg(formatApiError(err));
    }
  };

  const price = product?.price ?? 0;
  const discount = product?.discount ?? 0;
  const effectivePrice = product ? getEffectivePrice(product) : 0;
  const specEntries = Object.entries(product?.specs || {}).filter(
    ([, v]) => v !== undefined && v !== null && String(v).trim() !== ''
  );
  const avgRating =
    reviews.length > 0
      ? (reviews.reduce((sum, r) => sum + r.rating, 0) / reviews.length).toFixed(1)
      : null;

  const mode3D = product ? resolveCategory3DMode(product.category) : null;
  const isUsed = product ? isUsedLaptopProduct(product) : false;
  const usedDetails = product ? extractVerifiedUsedDetails(product) : null;
  const verifiedColor = product ? getSpecEntry(product.specs, ['Color', 'Finish']) : null;

  // Sibling configurations in the same brand & category
  const siblingModels = useMemo(() => {
    if (!product) return [];
    return relatedProducts
      .filter((r) => r.brand.toLowerCase() === product.brand.toLowerCase())
      .slice(0, 3);
  }, [product, relatedProducts]);

  const activeImageUrl = product?.images?.[selectedImage]?.url || null;

  const handleZoomMove = (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * 100;
    const y = ((e.clientY - rect.top) / rect.height) * 100;
    setZoomOrigin({ x, y });
  };

  return (
    <div className="min-h-screen flex flex-col overflow-x-clip bg-white text-slate-900">
      <StoreNavbar />

      <main className="mx-auto w-full max-w-[1320px] flex-1 px-3 py-5 min-[380px]:px-4 sm:px-8 sm:py-8">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2 font-mono text-[11px] text-slate-400 sm:mb-6 sm:gap-3 sm:text-xs">
          <div>
            <Link href="/" className="hover:text-[#0B4392]">
              Home
            </Link>{' '}
            /{' '}
            <Link href="/products" className="hover:text-[#0B4392]">
              Catalogue
            </Link>{' '}
            /{' '}
            {product?.category && (
              <>
                <Link
                  href={`/products?category=${encodeURIComponent(product.category)}`}
                  className="hover:text-[#0B4392]"
                >
                  {product.category}
                </Link>{' '}
                /{' '}
              </>
            )}
            <span className="font-semibold text-[#0B1220]">{product?.name || 'Detail'}</span>
          </div>
        </div>

        {statusMsg && (
          <div className="mb-5 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-800">
            {statusMsg}
          </div>
        )}
        {errorMsg && (
          <div className="mb-5 rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-700">
            {errorMsg}
          </div>
        )}

        {loading ? (
          <div className="grid gap-8 lg:grid-cols-2">
            <div className="h-96 animate-pulse rounded-3xl bg-slate-100" />
            <div className="space-y-4">
              <div className="h-8 w-2/3 animate-pulse rounded-xl bg-slate-100" />
              <div className="h-12 w-1/3 animate-pulse rounded-xl bg-slate-100" />
              <div className="h-44 animate-pulse rounded-2xl bg-slate-100" />
            </div>
          </div>
        ) : !product ? (
          <div className="rounded-3xl border border-slate-200 p-14 text-center">
            <Cpu className="mx-auto h-10 w-10 text-slate-300" />
            <h1 className="mt-3 font-display text-2xl font-bold text-[#0B1220]">
              Product Not Found
            </h1>
            <p className="mt-1 text-sm text-slate-500">
              This item may have been removed or deactivated.
            </p>
            <Link
              href="/products"
              className="mt-5 inline-block rounded-full bg-[#0B4392] px-6 py-2.5 text-xs font-bold text-white"
            >
              Return to Catalogue
            </Link>
          </div>
        ) : (
          <div className="space-y-14">
            {/* Top 2-Column Hero Overview */}
            <div className="grid gap-10 lg:grid-cols-[1.05fr_0.95fr]">
              {/* Left: Immersive Gallery + Image Zoom + 3D Viewer */}
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  {mode3D && (
                    <div className="inline-flex rounded-full border border-slate-200 bg-slate-50 p-1">
                      <button
                        type="button"
                        onClick={() => setViewMode('gallery')}
                        className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
                          viewMode === 'gallery'
                            ? 'bg-[#0B4392] text-white shadow-2xs'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        <ImageIcon className="h-3.5 w-3.5" />
                        Studio Gallery
                      </button>
                      <button
                        type="button"
                        onClick={() => setViewMode('3d')}
                        className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
                          viewMode === '3d'
                            ? 'bg-[#F45E0C] text-white shadow-2xs'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        <Box className="h-3.5 w-3.5" />
                        Interactive 360° 3D
                      </button>
                    </div>
                  )}

                  {viewMode === '3d' && (mode3D === 'pc' || mode3D === 'laptop') && (
                    <label className="flex items-center gap-2 rounded-full border border-slate-200 bg-white px-3.5 py-1.5 font-mono text-[11px] text-slate-700">
                      <span>Exploded View</span>
                      <input
                        type="range"
                        min={0}
                        max={1}
                        step={0.02}
                        value={explode3D}
                        onChange={(e) => setExplode3D(Number(e.target.value))}
                        className="w-24 accent-[#F45E0C]"
                      />
                    </label>
                  )}

                  {viewMode === 'gallery' && activeImageUrl && (
                    <button
                      type="button"
                      onClick={() => setLightboxOpen(true)}
                      className="ml-auto inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-600 transition hover:border-[#0B4392] hover:text-[#0B4392]"
                    >
                      <Maximize2 className="h-3.5 w-3.5" />
                      Expand
                    </button>
                  )}
                </div>

                {/* Main Stage */}
                {viewMode === '3d' && mode3D ? (
                  <div className="relative h-[260px] overflow-hidden rounded-2xl border border-[#0B4392]/25 bg-[#041229] sm:h-[360px] sm:rounded-3xl lg:h-[460px]">
                    <Interactive3DShowcaseCanvas mode={mode3D} explode={explode3D} />
                  </div>
                ) : (
                  <div
                    onMouseEnter={() => activeImageUrl && setZoomActive(true)}
                    onMouseLeave={() => setZoomActive(false)}
                    onMouseMove={handleZoomMove}
                    onClick={() => activeImageUrl && setLightboxOpen(true)}
                    className={`relative flex h-[250px] items-center justify-center overflow-hidden rounded-2xl border border-slate-200/90 bg-slate-50/70 p-4 sm:h-[340px] sm:rounded-3xl sm:p-6 lg:h-[440px] ${
                      activeImageUrl ? 'cursor-zoom-in' : ''
                    }`}
                  >
                    {activeImageUrl ? (
                      <>
                        <img
                          {...productImage(activeImageUrl, 'detail')}
                          alt={product.name}
                          style={{
                            transform: zoomActive ? 'scale(1.75)' : 'scale(1)',
                            transformOrigin: `${zoomOrigin.x}% ${zoomOrigin.y}%`,
                          }}
                          className="h-full w-full object-contain transition-transform duration-150 ease-out"
                        />
                        <span className="pointer-events-none absolute bottom-3 right-3 rounded-full border border-slate-200 bg-white/90 px-3 py-1 font-mono text-[10px] text-slate-500 backdrop-blur-xs">
                          Hover to zoom · Click to expand
                        </span>
                      </>
                    ) : (
                      <div className="flex flex-col items-center gap-3 text-slate-400">
                        <Cpu className="h-20 w-20 stroke-[1.3] text-[#0B4392]" />
                        <span className="font-mono text-xs uppercase tracking-widest">
                          {product.brand} · {product.category}
                        </span>
                      </div>
                    )}
                  </div>
                )}

                {viewMode === 'gallery' && product.images && product.images.length > 1 && (
                  <div className="flex gap-2.5 overflow-x-auto pb-1 sm:gap-3">
                    {product.images.map((img, idx) => (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => setSelectedImage(idx)}
                        className={`h-14 w-14 shrink-0 overflow-hidden rounded-xl border bg-white p-1.5 transition sm:h-20 sm:w-20 sm:rounded-2xl sm:p-2 ${
                          selectedImage === idx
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

              {/* Right: Metadata, Pricing, Configuration, Purchase Controls */}
              <div className="space-y-6">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded-full bg-blue-50 px-3 py-1 font-mono text-[11px] font-bold uppercase text-[#0B4392]">
                    {product.category}
                  </span>
                  <span className="rounded-full bg-slate-100 px-3 py-1 font-mono text-[11px] font-bold text-slate-700">
                    {product.brand}
                  </span>
                  {isUsed && (
                    <span className="rounded-full bg-[#041229] px-3 py-1 font-mono text-[11px] font-bold text-[#F45E0C]">
                      Certified Used
                    </span>
                  )}
                  <span
                    className={`rounded-full px-3 py-1 text-xs font-semibold ${
                      product.stock > 0
                        ? 'bg-emerald-50 text-emerald-700'
                        : 'bg-red-50 text-red-600'
                    }`}
                  >
                    {product.stock > 0 ? `${product.stock} in stock` : 'Out of stock'}
                  </span>
                  {avgRating && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-3 py-1 text-xs font-semibold text-amber-800">
                      <Star className="h-3.5 w-3.5 fill-[#F45E0C] text-[#F45E0C]" />
                      {avgRating} ({reviews.length})
                    </span>
                  )}
                </div>

                <h1 className="font-display text-2xl font-bold tracking-tight text-[#0B1220] sm:text-3xl lg:text-4xl">
                  {product.name}
                </h1>

                <div className="flex flex-wrap items-baseline gap-2.5 border-y border-slate-100 py-3 sm:gap-3.5 sm:py-4">
                  <span className="font-display text-2xl font-bold text-[#0B4392] sm:text-3xl lg:text-4xl">
                    Rs. {effectivePrice.toLocaleString()}
                  </span>
                  {discount > 0 && (
                    <>
                      <span className="font-mono text-base text-slate-400 line-through">
                        Rs. {price.toLocaleString()}
                      </span>
                      <span className="rounded-full bg-[#F45E0C] px-3 py-0.5 font-mono text-xs font-bold text-white">
                        Save {discount}%
                      </span>
                    </>
                  )}
                </div>

                {product.sale && (
                  <div
                    className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border px-4 py-3 text-xs"
                    style={{
                      borderColor: product.sale.themeColor || '#F45E0C',
                      backgroundColor: 'rgba(244, 94, 12, 0.06)',
                    }}
                  >
                    <Link
                      href={`/sale/${product.sale.slug}`}
                      className="font-bold hover:underline"
                      style={{ color: product.sale.themeColor || '#F45E0C' }}
                    >
                      {product.sale.title}
                    </Link>
                    <div className="flex items-center gap-3 text-slate-700">
                      <span>
                        Ends in <Countdown targetDate={product.sale.endsAt} compact dark={false} />
                      </span>
                      {product.sale.remaining !== null && (
                        <span className="font-bold text-red-600">
                          {product.sale.remaining} left at sale price
                        </span>
                      )}
                    </div>
                  </div>
                )}

                <p className="text-[15px] leading-relaxed text-slate-600">
                  {product.description && product.description.trim().length > 0
                    ? product.description
                    : `${product.brand} ${product.name} — verified hardware stocked live at Computer Channel with formal invoice and official warranty support.`}
                </p>

                {/* Verified Configuration / Sibling Selectors */}
                {(verifiedColor || siblingModels.length > 0) && (
                  <div className="space-y-3 rounded-2xl border border-slate-200/80 bg-slate-50/70 p-4">
                    {verifiedColor && (
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-mono uppercase tracking-wider text-slate-500">
                          Verified Finish
                        </span>
                        <span className="rounded-full border border-slate-200 bg-white px-3 py-1 font-semibold text-[#0B1220]">
                          {verifiedColor}
                        </span>
                      </div>
                    )}
                    {siblingModels.length > 0 && (
                      <div>
                        <div className="mb-2 font-mono text-[10px] font-semibold uppercase tracking-widest text-slate-400">
                          Other {product.brand} {product.category} Configurations
                        </div>
                        <div className="flex flex-wrap gap-2">
                          {siblingModels.map((sib) => (
                            <Link
                              key={sib._id}
                              href={`/products/${sib._id}`}
                              className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:border-[#0B4392] hover:text-[#0B4392]"
                            >
                              {sib.name} · Rs. {getEffectivePrice(sib).toLocaleString()}
                            </Link>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {/* Used Laptop Verified Inspection Details (only when product is used) */}
                {isUsed && usedDetails && (
                  <div className="rounded-2xl border border-[#0B4392]/25 bg-[#041229] p-5 text-white">
                    <div className="mb-3 flex items-center gap-2 font-mono text-[11px] font-bold uppercase tracking-widest text-[#F45E0C]">
                      <Award className="h-4 w-4" />
                      Certified Pre-Owned Inspection
                    </div>
                    <div className="grid grid-cols-2 gap-2.5">
                      {usedDetails.conditionGrade && (
                        <div className="rounded-xl border border-white/10 bg-white/5 px-3 py-2">
                          <div className="font-mono text-[10px] text-slate-400">Condition Grade</div>
                          <div className="text-sm font-bold">{usedDetails.conditionGrade}</div>
                        </div>
                      )}
                      {usedDetails.batteryHealth && (
                        <div className="rounded-xl border border-white/10 bg-white/5 px-3 py-2">
                          <div className="flex items-center gap-1 font-mono text-[10px] text-slate-400">
                            <BatteryCharging className="h-3 w-3 text-emerald-400" />
                            Battery Health
                          </div>
                          <div className="text-sm font-bold">{usedDetails.batteryHealth}</div>
                        </div>
                      )}
                      {usedDetails.warranty && (
                        <div className="rounded-xl border border-white/10 bg-white/5 px-3 py-2">
                          <div className="font-mono text-[10px] text-slate-400">Warranty</div>
                          <div className="text-sm font-bold">{usedDetails.warranty}</div>
                        </div>
                      )}
                      {usedDetails.cosmeticCondition && (
                        <div className="rounded-xl border border-white/10 bg-white/5 px-3 py-2">
                          <div className="font-mono text-[10px] text-slate-400">Cosmetic</div>
                          <div className="text-sm font-bold">{usedDetails.cosmeticCondition}</div>
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {/* Purchase & Utility Actions */}
                <div ref={buySectionRef} className="space-y-3 pt-1">
                  <div className="flex flex-wrap items-center gap-3">
                    {user?.role !== 'admin' && (
                      <>
                        <input
                          type="number"
                          min={1}
                          max={Math.max(product.stock, 1)}
                          value={qty}
                          onChange={(e) => setQty(Math.max(1, Number(e.target.value)))}
                          aria-label="Quantity"
                          className="w-20 rounded-full border border-slate-200 px-3 py-3 text-center font-mono text-sm font-bold focus:border-[#0B4392] focus:outline-none"
                        />
                        <MagneticButton>
                          <button
                            type="button"
                            disabled={product.stock <= 0 || adding}
                            onClick={handleAddToCart}
                            className={`inline-flex h-12 items-center gap-2 rounded-full px-8 text-sm font-bold text-white shadow-md transition disabled:cursor-not-allowed disabled:opacity-50 ${
                              addedOk
                                ? 'bg-emerald-600'
                                : 'bg-[#F45E0C] hover:bg-[#D94E04]'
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
                                    : 'Sign in to Add to Cart'}
                            </span>
                          </button>
                        </MagneticButton>
                      </>
                    )}

                    <button
                      type="button"
                      onClick={() => toggleCompare(product)}
                      className={`inline-flex h-12 items-center gap-1.5 rounded-full border px-5 text-xs font-bold transition ${
                        isComparing(product._id)
                          ? 'border-[#0B4392] bg-[#0B4392] text-white'
                          : 'border-slate-200 bg-white text-slate-700 hover:border-[#0B4392] hover:text-[#0B4392]'
                      }`}
                    >
                      <Scale className="h-4 w-4" />
                      {isComparing(product._id) ? 'Comparing' : 'Compare'}
                    </button>

                    {user?.role !== 'admin' && (
                      <button
                        type="button"
                        onClick={handleToggleWishlist}
                        aria-label="Toggle wishlist"
                        className={`flex h-12 w-12 items-center justify-center rounded-full border transition ${
                          wishlisted
                            ? 'border-red-200 bg-red-50 text-red-500'
                            : 'border-slate-200 bg-white text-slate-500 hover:border-red-200 hover:text-red-500'
                        }`}
                      >
                        <Heart className={`h-4 w-4 ${wishlisted ? 'fill-red-500' : ''}`} />
                      </button>
                    )}
                  </div>

                  <div className="flex flex-wrap gap-2.5 pt-1">
                    <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-200/80 bg-slate-50 px-3.5 py-1.5 text-xs font-semibold text-slate-700">
                      <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" />
                      Official Store Warranty
                    </span>
                    <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-200/80 bg-slate-50 px-3.5 py-1.5 text-xs font-semibold text-slate-700">
                      <Truck className="h-3.5 w-3.5 text-[#0B4392]" />
                      Tracked Nationwide Dispatch
                    </span>
                  </div>
                </div>
              </div>
            </div>

            {/* Technical Specifications Table */}
            {specEntries.length > 0 && (
              <section className="rounded-3xl border border-slate-200/90 bg-slate-50/60 p-6 sm:p-8">
                <div className="mb-5 flex items-center gap-2.5">
                  <Sparkles className="h-4 w-4 text-[#F45E0C]" />
                  <h2 className="font-display text-2xl font-bold text-[#0B1220]">
                    Verified Technical Specifications
                  </h2>
                </div>
                <dl className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  {specEntries.map(([key, val]) => {
                    const lower = key.toLowerCase();
                    const SpecIcon =
                      lower.includes('drive') || lower.includes('ssd')
                        ? HardDrive
                        : lower.includes('screen') || lower.includes('display')
                          ? Monitor
                          : lower.includes('color')
                            ? Palette
                            : lower.includes('brand')
                              ? Tag
                              : Cpu;
                    return (
                      <div
                        key={key}
                        className="flex items-start gap-3 rounded-2xl border border-slate-200/80 bg-white px-4 py-3.5 shadow-2xs"
                      >
                        <SpecIcon className="mt-0.5 h-4 w-4 shrink-0 text-[#0B4392]" />
                        <div className="min-w-0">
                          <dt className="font-mono text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                            {key}
                          </dt>
                          <dd className="mt-0.5 text-sm font-bold text-[#0B1220]">
                            {String(val)}
                          </dd>
                        </div>
                      </div>
                    );
                  })}
                </dl>
              </section>
            )}

            {/* Related Products */}
            {relatedProducts.length > 0 && (
              <section>
                <div className="mb-6 flex items-end justify-between border-b border-slate-200/80 pb-4">
                  <div>
                    <div className="font-mono text-[11px] font-semibold uppercase tracking-[0.2em] text-[#0B4392]">
                      Compatible &amp; Similar
                    </div>
                    <h2 className="mt-1 font-display text-2xl font-bold text-[#0B1220]">
                      Related Hardware
                    </h2>
                  </div>
                  <Link
                    href={`/products?category=${encodeURIComponent(product.category)}`}
                    className="text-xs font-bold text-[#0B4392] hover:text-[#F45E0C]"
                  >
                    View All in {product.category} →
                  </Link>
                </div>
                <div className="grid grid-cols-2 gap-2.5 min-[380px]:gap-3 sm:gap-5 lg:grid-cols-4">
                  {relatedProducts.map((rel) => (
                    <ProductCard key={rel._id} product={rel} />
                  ))}
                </div>
              </section>
            )}

            {/* Reviews Section */}
            <section className="grid gap-8 border-t border-slate-200 pt-10 lg:grid-cols-2">
              <div>
                <h2 className="font-display text-2xl font-bold text-[#0B1220]">
                  Customer Reviews ({reviews.length})
                </h2>
                {reviews.length === 0 ? (
                  <p className="mt-2 text-sm text-slate-500">No approved reviews yet.</p>
                ) : (
                  <div className="mt-4 space-y-4">
                    {reviews.map((rev) => {
                      const revUser = typeof rev.user === 'object' ? rev.user : null;
                      const isOwner =
                        user && (revUser?._id === user._id || revUser?._id === user.id);
                      const isEditing = editingReviewId === rev._id;

                      return (
                        <div
                          key={rev._id}
                          className="rounded-2xl border border-slate-200 bg-slate-50/70 p-5"
                        >
                          <div className="flex items-center justify-between">
                            <strong className="text-sm font-bold text-[#0B1220]">
                              {revUser?.name || 'Customer'}
                            </strong>
                            <span className="rounded-full bg-amber-100 px-2.5 py-0.5 font-mono text-xs font-bold text-amber-800">
                              {rev.rating} / 5 ★
                            </span>
                          </div>
                          {isEditing ? (
                            <div className="mt-3 space-y-2">
                              <select
                                value={editRating}
                                onChange={(e) => setEditRating(Number(e.target.value))}
                                className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs"
                              >
                                {[5, 4, 3, 2, 1].map((n) => (
                                  <option key={n} value={n}>
                                    {n} Stars
                                  </option>
                                ))}
                              </select>
                              <textarea
                                rows={2}
                                value={editComment}
                                onChange={(e) => setEditComment(e.target.value)}
                                className="w-full rounded-xl border border-slate-200 bg-white p-2.5 text-sm"
                              />
                              <div className="flex gap-2">
                                <button
                                  type="button"
                                  onClick={() => handleSaveEdit(rev._id)}
                                  className="rounded-full bg-[#0B4392] px-4 py-1.5 text-xs font-semibold text-white"
                                >
                                  Save
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setEditingReviewId(null)}
                                  className="rounded-full border border-slate-200 bg-white px-4 py-1.5 text-xs"
                                >
                                  Cancel
                                </button>
                              </div>
                            </div>
                          ) : (
                            <>
                              <p className="mt-2 text-sm text-slate-700">{rev.comment}</p>
                              {isOwner && (
                                <div className="mt-3 flex gap-2">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setEditingReviewId(rev._id);
                                      setEditRating(rev.rating);
                                      setEditComment(rev.comment);
                                    }}
                                    className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-white px-3 py-1 text-xs font-semibold text-slate-700"
                                  >
                                    <Pencil className="h-3 w-3" /> Edit
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleDeleteReview(rev._id)}
                                    className="inline-flex items-center gap-1 rounded-full border border-red-200 bg-red-50 px-3 py-1 text-xs font-semibold text-red-700"
                                  >
                                    <Trash2 className="h-3 w-3" /> Delete
                                  </button>
                                </div>
                              )}
                            </>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {user?.role === 'customer' && (
                <div className="h-fit rounded-3xl border border-slate-200 bg-slate-50/70 p-6 sm:p-7">
                  <h2 className="font-display text-xl font-bold text-[#0B1220]">
                    Write a Review
                  </h2>
                  <form onSubmit={handleCreateReview} className="mt-4 space-y-4">
                    <div>
                      <label className="block font-mono text-xs font-semibold uppercase tracking-wider text-slate-500">
                        Rating
                      </label>
                      <select
                        value={rating}
                        onChange={(e) => setRating(Number(e.target.value))}
                        className="mt-1.5 w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm"
                      >
                        {[5, 4, 3, 2, 1].map((n) => (
                          <option key={n} value={n}>
                            {n} Star{n > 1 ? 's' : ''}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block font-mono text-xs font-semibold uppercase tracking-wider text-slate-500">
                        Comment
                      </label>
                      <textarea
                        rows={3}
                        required
                        value={comment}
                        onChange={(e) => setComment(e.target.value)}
                        placeholder="Share your hardware experience..."
                        className="mt-1.5 w-full rounded-xl border border-slate-200 bg-white p-3.5 text-sm"
                      />
                    </div>
                    <button
                      type="submit"
                      className="rounded-full bg-[#0B4392] px-6 py-2.5 text-xs font-bold text-white transition hover:bg-[#F45E0C]"
                    >
                      Submit Review
                    </button>
                  </form>
                </div>
              )}
            </section>
          </div>
        )}
      </main>

      {/* Sticky Bottom Purchase Bar */}
      {product && showStickyBar && user?.role !== 'admin' && (
        <div className="animate-cc-fade-up fixed inset-x-0 bottom-0 z-40 border-t border-slate-200 bg-white/95 py-3 shadow-[0_-8px_30px_rgba(11,18,32,0.08)] backdrop-blur-xl print:hidden">
          <div className="mx-auto flex max-w-[1320px] items-center justify-between gap-4 px-4 sm:px-8">
            <div className="flex min-w-0 items-center gap-3">
              {activeImageUrl && (
                <img
                  {...productImage(activeImageUrl, 'thumb')} loading="lazy"
                  alt={product.name}
                  className="hidden h-11 w-11 rounded-xl border border-slate-100 bg-white object-contain p-1 sm:block"
                />
              )}
              <div className="min-w-0">
                <div className="truncate font-display text-sm font-bold text-[#0B1220]">
                  {product.name}
                </div>
                <div className="font-mono text-xs font-bold text-[#0B4392]">
                  Rs. {effectivePrice.toLocaleString()}
                </div>
              </div>
            </div>

            <button
              type="button"
              disabled={product.stock <= 0 || adding}
              onClick={handleAddToCart}
              className="inline-flex shrink-0 items-center gap-2 rounded-full bg-[#F45E0C] px-6 py-2.5 text-xs font-bold text-white shadow-sm transition hover:bg-[#D94E04] disabled:opacity-50"
            >
              <ShoppingCart className="h-4 w-4" />
              <span>
                {product.stock <= 0 ? 'Out of Stock' : addedOk ? 'Added!' : 'Add to Cart'}
              </span>
            </button>
          </div>
        </div>
      )}

      {/* Full-Screen Gallery Lightbox */}
      {lightboxOpen && activeImageUrl && product && (
        <div
          role="dialog"
          aria-modal="true"
          onClick={() => setLightboxOpen(false)}
          className="fixed inset-0 z-[85] flex items-center justify-center bg-[#040c1b]/90 p-6 backdrop-blur-lg"
        >
          <button
            type="button"
            onClick={() => setLightboxOpen(false)}
            aria-label="Close expanded image"
            className="absolute right-6 top-6 rounded-full border border-white/20 bg-white/10 p-2.5 text-white hover:bg-white/20"
          >
            <X className="h-5 w-5" />
          </button>
          <img
            src={activeImageUrl}
            alt={product.name}
            onClick={(e) => e.stopPropagation()}
            className="max-h-[85vh] max-w-[92vw] rounded-2xl bg-white/95 object-contain p-4 shadow-2xl"
          />
        </div>
      )}

      <StoreFooter />
    </div>
  );
}
