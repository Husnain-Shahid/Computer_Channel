'use client';

import { productImage } from '@/lib/productImage';

import { useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  Check,
  Cpu,
  Eye,
  Gamepad2,
  HardDrive,
  Heart,
  Keyboard,
  Laptop,
  Loader2,
  Monitor,
  Scale,
  ShieldCheck,
  ShoppingCart,
  Star,
  Tag,
} from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { useStoreUI } from '@/context/StoreUIContext';
import { apiClient, formatApiError } from '@/lib/apiClient';
import { invalidateCache } from '@/lib/quickCache';
import { getEffectivePrice } from '@/lib/productUtils';
import { SaleProgressBar } from '@/components/store/sale/SaleProgressBar';
import type { Product } from '@/types';

interface ProductCardProps {
  product: Product;
  compact?: boolean;
  glassy?: boolean;
  showSaleProgress?: boolean;
  initialWishlisted?: boolean;
}

function CategorySilhouette({ category }: { category: string }) {
  const lower = (category || '').toLowerCase();
  const Icon = lower.includes('laptop')
    ? Laptop
    : lower.includes('gam')
      ? Gamepad2
      : lower.includes('key') || lower.includes('mouse') || lower.includes('access')
        ? Keyboard
        : lower.includes('pc') || lower.includes('desktop') || lower.includes('monitor')
          ? Monitor
          : Cpu;

  return (
    <div className="relative flex h-full w-full flex-col items-center justify-center overflow-hidden bg-gradient-to-br from-slate-100 via-slate-50 to-blue-50/60">
      <div className="relative z-10 flex h-16 w-16 items-center justify-center rounded-2xl border border-slate-200/80 bg-white/90 text-[#0B4392] shadow-xs transition-transform duration-300 group-hover:scale-105">
        <Icon className="h-8 w-8 stroke-[1.5]" />
      </div>
      <span className="relative z-10 mt-2 font-mono text-[10px] uppercase tracking-widest text-slate-400">
        {category || 'Hardware'}
      </span>
    </div>
  );
}

export function ProductCard({
  product,
  compact = false,
  glassy = false,
  showSaleProgress = false,
  initialWishlisted = false,
}: ProductCardProps) {
  const { user } = useAuth();
  const { openQuickView, isComparing, toggleCompare } = useStoreUI();
  const router = useRouter();

  const [adding, setAdding] = useState(false);
  const [addedBurst, setAddedBurst] = useState(false);
  const [wishlistedOverride, setWishlistedOverride] = useState<{
    id: string;
    initial: boolean;
    value: boolean;
  } | null>(null);
  const [feedback, setFeedback] = useState('');
  const [imgOverride, setImgOverride] = useState<{ id: string; idx: number } | null>(null);
  const cardRef = useRef<HTMLDivElement | null>(null);
  const sheenRef = useRef<HTMLDivElement | null>(null);
  const motionAllowedRef = useRef<boolean | null>(null);

  const handleCardPointerMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (motionAllowedRef.current === null && typeof window !== 'undefined') {
      motionAllowedRef.current =
        !window.matchMedia('(pointer: coarse)').matches &&
        !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    }
    if (!motionAllowedRef.current || !cardRef.current) return;

    const rect = cardRef.current.getBoundingClientRect();
    const px = (e.clientX - rect.left) / rect.width;
    const py = (e.clientY - rect.top) / rect.height;
    const rx = -(py - 0.5) * 4.5;
    const ry = (px - 0.5) * 5.0;
    cardRef.current.style.transform = `perspective(1000px) rotateX(${rx.toFixed(2)}deg) rotateY(${ry.toFixed(2)}deg) translate3d(0, -4px, 0)`;

    if (sheenRef.current) {
      sheenRef.current.style.opacity = '1';
      sheenRef.current.style.background = `radial-gradient(280px circle at ${(px * 100).toFixed(1)}% ${(py * 100).toFixed(1)}%, rgba(29, 78, 216, 0.075), transparent 72%)`;
    }
  };

  const handleCardPointerLeave = () => {
    if (cardRef.current) {
      cardRef.current.style.transform = '';
    }
    if (sheenRef.current) {
      sheenRef.current.style.opacity = '0';
    }
  };

  const wishlisted =
    wishlistedOverride &&
    wishlistedOverride.id === product._id &&
    wishlistedOverride.initial === initialWishlisted
      ? wishlistedOverride.value
      : initialWishlisted;

  const images = product.images || [];
  const primaryIdx = Math.max(
    0,
    images.findIndex((img) => img.isPrimary)
  );
  const activeImageIdx =
    imgOverride && imgOverride.id === product._id ? imgOverride.idx : primaryIdx;

  const price = product.price ?? 0;
  const discount = product.discount ?? 0;
  const stock = product.stock ?? 0;
  const discountedPrice = getEffectivePrice(product);
  const displayedImage = images[activeImageIdx]?.url || images[0]?.url || null;

  const specHighlights = Object.entries(product.specs || {})
    .filter(([k, v]) => k && v !== undefined && v !== null && String(v).trim() !== '' && k.toLowerCase() !== 'color')
    .slice(0, 4)
    .map(([k, v]) => ({ key: k, value: String(v) }));

  const avgRating = product.averageRating ?? 0;
  const reviewCount = product.reviewCount ?? 0;
  const compared = isComparing(product._id);

  const pickSpecIcon = (key: string) => {
    const lower = key.toLowerCase();
    if (lower.includes('drive') || lower.includes('storage') || lower.includes('ssd')) {
      return HardDrive;
    }
    if (lower.includes('screen') || lower.includes('display')) {
      return Monitor;
    }
    return Cpu;
  };

  const handleAddToCart = async () => {
    setFeedback('');
    if (!user) {
      router.push(`/login?next=${encodeURIComponent(`/products/${product._id}`)}`);
      return;
    }
    if (user.role === 'admin') return;

    setAdding(true);
    try {
      await apiClient.post('/cart', { productId: product._id, quantity: 1 });
      invalidateCache('cart:');
      window.dispatchEvent(new Event('cc-cart-updated'));
      setAddedBurst(true);
      setFeedback('Added to Cart');
      setTimeout(() => {
        setAddedBurst(false);
        setFeedback('');
      }, 1700);
    } catch (err) {
      setFeedback(formatApiError(err, 'Failed'));
      setTimeout(() => setFeedback(''), 2200);
    } finally {
      setAdding(false);
    }
  };

  const handleToggleWishlist = async () => {
    if (!user) {
      router.push(`/login?next=${encodeURIComponent(`/products/${product._id}`)}`);
      return;
    }
    if (user.role === 'admin') return;
    try {
      const res = await apiClient.post<{ wishlisted: boolean }>(
        `/wishlist/${product._id}`
      );
      setWishlistedOverride({
        id: product._id,
        initial: initialWishlisted,
        value: Boolean(res.data.wishlisted),
      });
      window.dispatchEvent(new Event('cc-wishlist-updated'));
    } catch {
      // Ignore transient errors
    }
  };

  return (
    <div
      ref={cardRef}
      onMouseMove={handleCardPointerMove}
      onMouseLeave={handleCardPointerLeave}
      className={`group relative flex min-w-0 flex-col justify-between rounded-xl p-2.5 sm:rounded-2xl sm:p-4 transition-[transform,box-shadow,border-color,background-color] duration-300 ease-out hover:-translate-y-1.5 ${
        glassy
          ? 'border border-white/65 bg-white/92 backdrop-blur-xl shadow-[0_10px_30px_rgba(4,18,41,0.28)] hover:bg-white hover:shadow-[0_18px_42px_rgba(4,18,41,0.38)]'
          : 'border border-slate-200/90 bg-white shadow-[0_2px_10px_rgba(11,18,32,0.03)] hover:border-[#0B4392]/40 hover:shadow-[0_18px_40px_rgba(11,18,32,0.09)]'
      }`}
    >
      {/* Dynamic Hover Spotlight Sheen (GPU-only, zero React re-renders) */}
      <div
        ref={sheenRef}
        aria-hidden="true"
        style={{ opacity: 0 }}
        className="pointer-events-none absolute inset-0 z-0 rounded-xl sm:rounded-2xl transition-opacity duration-300"
      />
      {discount > 0 && (
        <span className="absolute left-2 top-2 sm:left-4 sm:top-4 z-20 rounded-full bg-[#F45E0C] px-1.5 py-0.5 sm:px-2.5 font-mono text-[9px] sm:text-[11px] font-bold text-white shadow-xs">
          -{discount}%
        </span>
      )}

      <div className="absolute right-2 top-2 sm:right-4 sm:top-4 z-20 flex items-center gap-1 sm:gap-1.5">
        <button
          type="button"
          onClick={() => openQuickView(product)}
          aria-label={`Quick view ${product.name}`}
          title="Quick View"
          className="rounded-full border border-slate-200/80 bg-white/95 p-1 sm:p-1.5 text-slate-500 opacity-100 shadow-xs transition-all duration-200 hover:border-[#0B4392] hover:text-[#0B4392] md:opacity-0 md:group-hover:opacity-100"
        >
          <Eye className="h-3 w-3 sm:h-3.5 sm:w-3.5" />
        </button>

        <button
          type="button"
          onClick={() => toggleCompare(product)}
          aria-label={compared ? 'Remove from comparison' : 'Compare product'}
          title={compared ? 'Comparing' : 'Compare'}
          className={`hidden min-[360px]:inline-flex rounded-full border p-1 sm:p-1.5 shadow-xs transition-all duration-200 ${
            compared
              ? 'border-[#0B4392] bg-[#0B4392] text-white opacity-100'
              : 'border-slate-200/80 bg-white/95 text-slate-500 opacity-100 hover:border-[#0B4392] hover:text-[#0B4392] md:opacity-0 md:group-hover:opacity-100'
          }`}
        >
          <Scale className="h-3 w-3 sm:h-3.5 sm:w-3.5" />
        </button>

        {user?.role !== 'admin' && (
          <button
            type="button"
            onClick={handleToggleWishlist}
            aria-label={wishlisted ? 'Remove from wishlist' : 'Add to wishlist'}
            title={wishlisted ? 'Saved to wishlist' : 'Save to wishlist'}
            className={`rounded-full border p-1 sm:p-1.5 shadow-xs transition-all duration-200 ${
              wishlisted
                ? 'border-red-200 bg-red-50 text-red-500 opacity-100'
                : 'border-slate-200/80 bg-white/95 text-slate-400 opacity-100 hover:border-red-200 hover:text-red-500 md:opacity-0 md:group-hover:opacity-100'
            }`}
          >
            <Heart className={`h-3 w-3 sm:h-3.5 sm:w-3.5 ${wishlisted ? 'fill-red-500 text-red-500' : ''}`} />
          </button>
        )}
      </div>

      <div className="min-w-0">
        <div
          className={`relative overflow-hidden rounded-lg sm:rounded-xl border border-slate-100 bg-slate-50/70 transition-colors duration-300 group-hover:border-blue-100 group-hover:bg-slate-50 ${
            compact ? 'h-24 min-[380px]:h-28 sm:h-36' : 'h-28 min-[380px]:h-32 sm:h-44 lg:h-48'
          }`}
          onMouseEnter={() => {
            if (images.length > 1) {
              setImgOverride({ id: product._id, idx: (activeImageIdx + 1) % images.length });
            }
          }}
          onMouseLeave={() => {
            if (images.length > 1) {
              setImgOverride({ id: product._id, idx: primaryIdx });
            }
          }}
        >
          <Link href={`/products/${product._id}`} className="block h-full w-full">
            {displayedImage ? (
              <img
                {...productImage(displayedImage, 'card')} loading="lazy"
                alt={product.name}
                className="h-full w-full object-contain p-2.5 sm:p-4 transition-transform duration-500 ease-out group-hover:scale-105"
              />
            ) : (
              <CategorySilhouette category={product.category} />
            )}
          </Link>

          {images.length > 1 && (
            <div className="absolute bottom-1.5 sm:bottom-2 left-1/2 z-10 flex -translate-x-1/2 items-center gap-1 rounded-full bg-white/85 px-1.5 py-0.5 sm:px-2 sm:py-1 shadow-2xs backdrop-blur-xs">
              {images.slice(0, 5).map((_, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={(e) => {
                    e.preventDefault();
                    setImgOverride({ id: product._id, idx });
                  }}
                  aria-label={`View image ${idx + 1}`}
                  className={`h-1 sm:h-1.5 rounded-full transition-all ${
                    activeImageIdx === idx
                      ? 'w-3 sm:w-4 bg-[#0B4392]'
                      : 'w-1 sm:w-1.5 bg-slate-300 hover:bg-slate-400'
                  }`}
                />
              ))}
            </div>
          )}
        </div>

        <Link href={`/products/${product._id}`} className="mt-2.5 sm:mt-3.5 block min-w-0">
          <div className="flex items-center justify-between gap-1.5 sm:gap-2">
            <span className="min-w-0 truncate font-mono text-[9px] sm:text-[10px] font-semibold uppercase tracking-wider sm:tracking-widest text-slate-400">
              {product.brand || product.category}
            </span>
            {stock <= 0 ? (
              <span className="inline-flex shrink-0 items-center gap-1 font-mono text-[9px] sm:text-[10px] font-semibold text-red-600">
                <span className="h-1.5 w-1.5 rounded-full bg-red-500" />
                Out
              </span>
            ) : (
              <span
                className={`inline-flex shrink-0 items-center gap-1 font-mono text-[9px] sm:text-[10px] font-semibold ${
                  stock <= (product.lowStockThreshold ?? 5)
                    ? 'text-amber-600'
                    : 'text-emerald-600'
                }`}
              >
                <span
                  className={`h-1.5 w-1.5 rounded-full ${
                    stock <= (product.lowStockThreshold ?? 5)
                      ? 'bg-amber-500'
                      : 'bg-emerald-500'
                  }`}
                />
                <span className="sm:hidden">{stock}</span>
                <span className="hidden sm:inline">{stock} ready</span>
              </span>
            )}
          </div>

          <h3 className="mt-1 line-clamp-2 font-display text-[12.5px] min-[380px]:text-[13.5px] sm:text-[15px] font-bold leading-snug text-[#0B1220] transition-colors group-hover:text-[#0B4392]">
            {product.name}
          </h3>

          {product.sale && (
            <span
              title={product.sale.title}
              className="mt-1.5 sm:mt-2 inline-block max-w-full truncate rounded-full px-2 py-0.5 sm:px-2.5 text-[9px] sm:text-[10px] font-bold text-white"
              style={{ backgroundColor: product.sale.themeColor || '#F45E0C' }}
            >
              {product.sale.title}
            </span>
          )}
        </Link>

        {showSaleProgress && product.sale && (
          <SaleProgressBar
            soldPercent={product.sale.soldPercent}
            remaining={product.sale.remaining}
            themeColor={product.sale.themeColor}
          />
        )}

        {!compact && (
          <div className="mt-2 sm:mt-3 flex flex-wrap gap-1 sm:gap-1.5">
            {specHighlights.length > 0 ? (
              specHighlights.map((item, idx) => {
                const Icon = pickSpecIcon(item.key);
                return (
                  <span
                    key={idx}
                    title={`${item.key}: ${item.value}`}
                    className={`${
                      idx >= 2 ? 'hidden sm:inline-flex' : 'inline-flex'
                    } items-center gap-1 rounded-md border border-slate-200/80 bg-slate-50 px-1.5 py-0.5 sm:px-2 text-[10px] sm:text-[11px] font-medium text-slate-600 transition-colors group-hover:border-blue-100`}
                  >
                    <Icon className="h-2.5 w-2.5 sm:h-3 sm:w-3 shrink-0 text-[#0B4392]/75" />
                    <span className="max-w-[82px] sm:max-w-[115px] truncate">{item.value}</span>
                  </span>
                );
              })
            ) : (
              <>
                {product.category && (
                  <span className="hidden sm:inline-flex items-center gap-1 rounded-md border border-slate-200/80 bg-slate-50 px-2 py-0.5 text-[11px] font-medium text-slate-600">
                    <Tag className="h-3 w-3 shrink-0 text-[#0B4392]/75" />
                    <span>{product.category}</span>
                  </span>
                )}
                <span className="hidden sm:inline-flex items-center gap-1 rounded-md border border-slate-200/80 bg-slate-50 px-2 py-0.5 text-[11px] font-medium text-slate-600">
                  <ShieldCheck className="h-3 w-3 shrink-0 text-emerald-600" />
                  <span>Verified Stock</span>
                </span>
              </>
            )}
          </div>
        )}
      </div>

      <div className="mt-2.5 border-t border-slate-100 pt-2 sm:mt-4 sm:pt-3">
        <div className="flex items-end justify-between gap-1.5 sm:gap-2">
          <div className="min-w-0">
            {discount > 0 && (
              <div className="truncate font-mono text-[10px] sm:text-[11px] text-slate-400 line-through">
                Rs. {price.toLocaleString()}
              </div>
            )}
            <div className="truncate font-display text-sm min-[380px]:text-[15px] sm:text-lg font-bold tracking-tight text-[#0B1220]">
              Rs. {discountedPrice.toLocaleString()}
            </div>
          </div>

          <div className="inline-flex shrink-0 items-center gap-0.5 sm:gap-1 rounded-full bg-slate-100 px-1.5 py-0.5 sm:px-2 text-[10px] sm:text-[11px] font-semibold text-slate-700">
            <Star className="h-2.5 w-2.5 sm:h-3 sm:w-3 fill-[#F45E0C] text-[#F45E0C]" />
            <span>{avgRating > 0 ? avgRating.toFixed(1) : 'New'}</span>
            {reviewCount > 0 && (
              <span className="hidden sm:inline text-[10px] font-normal text-slate-500">
                ({reviewCount})
              </span>
            )}
          </div>
        </div>

        {user?.role !== 'admin' && (
          <div className="mt-2 sm:mt-3 flex items-center gap-2">
            <button
              type="button"
              disabled={stock <= 0 || adding}
              onClick={handleAddToCart}
              className={`flex flex-1 items-center justify-center gap-1 sm:gap-1.5 rounded-lg sm:rounded-xl px-2 py-1.5 sm:px-3.5 sm:py-2 text-[11px] sm:text-xs font-semibold transition-all duration-200 disabled:cursor-not-allowed disabled:opacity-50 ${
                addedBurst
                  ? 'bg-emerald-600 text-white shadow-sm'
                  : 'border border-[#0B4392]/25 bg-[#0B4392]/[0.04] text-[#0B4392] hover:border-[#0B4392] hover:bg-[#0B4392] hover:text-white'
              }`}
            >
              {adding ? (
                <Loader2 className="h-3 w-3 sm:h-3.5 sm:w-3.5 animate-spin" />
              ) : addedBurst ? (
                <Check className="h-3 w-3 sm:h-3.5 sm:w-3.5" />
              ) : (
                <ShoppingCart className="h-3 w-3 sm:h-3.5 sm:w-3.5" />
              )}
              <span>
                {stock <= 0
                  ? 'Unavailable'
                  : feedback || (adding ? 'Adding...' : 'Add to Cart')}
              </span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
