'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import {
  ChevronDown,
  ChevronUp,
  Cpu,
  Pencil,
  RefreshCw,
  ShoppingBag,
  X,
} from 'lucide-react';
import { apiClient, formatApiError } from '@/lib/apiClient';
import { getCached, setCached } from '@/lib/quickCache';
import type { Cart } from '@/types';

function recomputeCart(items: Cart['items']): Cart {
  let subtotal = 0;
  const nextItems = items.map((item) => {
    const unit = item.product.effectiveUnitPrice ?? item.product.price ?? 0;
    const lineTotal = Math.round(unit * item.quantity * 100) / 100;
    subtotal = Math.round((subtotal + lineTotal) * 100) / 100;
    return { ...item, lineTotal };
  });
  return { items: nextItems, subtotal };
}

function broadcastCartCount(cart: Cart) {
  const count = cart.items.reduce((sum, item) => sum + item.quantity, 0);
  setCached('cart:data', cart);
  setCached('cart:count', count);
  queueMicrotask(() => {
    window.dispatchEvent(new CustomEvent('cc-cart-updated', { detail: { count } }));
  });
}

export default function CartPage() {
  const cachedCart = getCached<Cart>('cart:data');
  const [cart, setCart] = useState<Cart>(cachedCart || { items: [], subtotal: 0 });
  const [loading, setLoading] = useState(!cachedCart);
  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [shippingOpen, setShippingOpen] = useState(true);
  const [discountOpen, setDiscountOpen] = useState(false);
  const qtyTimersRef = useRef<Record<string, ReturnType<typeof setTimeout>>>({});

  const loadCart = async (showSpinner = false) => {
    if (showSpinner) setLoading(true);
    setError('');
    try {
      const res = await apiClient.get<{ cart: Cart }>('/cart');
      const next = res.data.cart || { items: [], subtotal: 0 };
      setCart(next);
      broadcastCartCount(next);
    } catch (err) {
      setError(formatApiError(err, 'Failed to load cart'));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadCart(!getCached<Cart>('cart:data'));
    return () => {
      Object.values(qtyTimersRef.current).forEach(clearTimeout);
    };
  }, []);

  const updateQty = (productId: string, quantity: number) => {
    if (quantity < 0) return;
    setError('');

    // Instant optimistic UI update (0ms)
    const filtered =
      quantity === 0
        ? cart.items.filter((i) => i.product._id !== productId)
        : cart.items.map((i) =>
            i.product._id === productId ? { ...i, quantity } : i
          );
    const optimistic = recomputeCart(filtered);
    setCart(optimistic);
    broadcastCartCount(optimistic);

    // Debounce rapid +/- clicks per product so server only receives final quantity
    if (qtyTimersRef.current[productId]) {
      clearTimeout(qtyTimersRef.current[productId]);
    }
    qtyTimersRef.current[productId] = setTimeout(async () => {
      try {
        const res = await apiClient.put<{ cart: Cart }>('/cart', { productId, quantity });
        setCart(res.data.cart);
        broadcastCartCount(res.data.cart);
      } catch (err) {
        setError(formatApiError(err));
        await loadCart(false);
      }
    }, 250);
  };

  const removeItem = async (productId: string) => {
    setError('');
    if (qtyTimersRef.current[productId]) {
      clearTimeout(qtyTimersRef.current[productId]);
    }
    const previous = cart;
    const optimistic = recomputeCart(
      cart.items.filter((i) => i.product._id !== productId)
    );
    setCart(optimistic);
    broadcastCartCount(optimistic);

    try {
      const res = await apiClient.delete<{ cart: Cart }>(`/cart/${productId}`);
      setCart(res.data.cart);
      broadcastCartCount(res.data.cart);
    } catch (err) {
      setCart(previous);
      broadcastCartCount(previous);
      setError(formatApiError(err));
    } finally {
      setUpdatingId(null);
    }
  };

  const clearCart = async () => {
    setError('');
    const previous = cart;
    const emptyCart: Cart = { items: [], subtotal: 0 };
    setCart(emptyCart);
    broadcastCartCount(emptyCart);
    try {
      const res = await apiClient.delete<{ cart: Cart }>('/cart');
      setCart(res.data.cart);
      broadcastCartCount(res.data.cart);
    } catch (err) {
      setCart(previous);
      broadcastCartCount(previous);
      setError(formatApiError(err));
    }
  };

  const totalItems = cart.items.reduce((sum, item) => sum + item.quantity, 0);

  return (
    <div className="space-y-6">
      {/* Breadcrumb & Title (matching reference) */}
      <div>
        <div className="text-xs text-slate-500">
          <Link href="/" className="hover:text-[#0B4392]">
            Home
          </Link>{' '}
          › <span className="font-medium text-slate-700">Shopping Cart</span>
        </div>
        <h1 className="mt-2 text-2xl sm:text-3xl font-bold tracking-tight text-[#0B1220]">
          Shopping Cart
        </h1>
      </div>

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      {loading ? (
        <div className="grid gap-8 lg:grid-cols-[1fr_360px]">
          <div className="h-64 animate-pulse rounded-xl bg-slate-200/70" />
          <div className="h-72 animate-pulse rounded-xl bg-[#F5F7FF]" />
        </div>
      ) : cart.items.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-12 text-center shadow-2xs">
          <ShoppingBag className="mx-auto h-10 w-10 text-slate-300" />
          <p className="mt-3 text-sm font-medium text-slate-600">
            Your shopping cart is empty.
          </p>
          <Link
            href="/products"
            className="mt-5 inline-flex items-center justify-center rounded-full bg-[#0B4392] px-6 py-2.5 text-sm font-semibold text-white transition hover:bg-[#093575]"
          >
            Continue Shopping
          </Link>
        </div>
      ) : (
        <div className="grid gap-8 lg:grid-cols-[1fr_360px] xl:grid-cols-[1fr_380px]">
          {/* Left Column: Cart Items Table + Bottom Pill Actions */}
          <div>
            {/* Desktop Table Header */}
            <div className="hidden md:grid md:grid-cols-[2.4fr_1fr_90px_1fr_44px] items-center gap-4 border-b border-slate-200 pb-3 text-xs font-bold text-[#0B1220]">
              <span>Item</span>
              <span>Price</span>
              <span>Qty</span>
              <span>Subtotal</span>
              <span className="sr-only">Actions</span>
            </div>

            {/* Items */}
            <div className="divide-y divide-slate-200 border-b border-slate-200">
              {cart.items.map((item) => {
                const unitPrice = item.product.effectiveUnitPrice ?? item.product.price ?? 0;
                const origPrice = item.product.price ?? unitPrice;
                const hasDiscount = (item.product.discount ?? 0) > 0 && unitPrice < origPrice;
                const isBusy = updatingId === item.product._id;

                return (
                  <div
                    key={item.product._id}
                    className={`py-5 transition ${isBusy ? 'opacity-60' : ''}`}
                  >
                    <div className="grid grid-cols-1 gap-4 md:grid-cols-[2.4fr_1fr_90px_1fr_44px] md:items-center">
                      {/* Item Thumbnail + Name */}
                      <div className="flex items-start sm:items-center gap-4">
                        <Link
                          href={`/products/${item.product._id}`}
                          className="flex h-20 w-20 sm:h-24 sm:w-24 shrink-0 items-center justify-center rounded-lg border border-slate-100 bg-white p-1.5"
                        >
                          {item.product.images?.[0]?.url ? (
                            <img
                              src={item.product.images[0].url}
                              alt={item.product.name}
                              className="h-full w-full object-contain"
                            />
                          ) : (
                            <Cpu className="h-8 w-8 text-slate-300" />
                          )}
                        </Link>
                        <div className="min-w-0 flex-1">
                          <Link
                            href={`/products/${item.product._id}`}
                            className="text-sm font-medium leading-snug text-slate-900 hover:text-[#0B4392] line-clamp-3"
                          >
                            {item.product.name}
                          </Link>
                          <div className="mt-1 flex flex-wrap items-center gap-2 text-[11px] text-slate-500">
                            <span>{item.product.brand}</span>
                            <span>•</span>
                            <span
                              className={
                                item.product.stock > 0
                                  ? 'font-medium text-emerald-700'
                                  : 'font-semibold text-red-600'
                              }
                            >
                              {item.product.stock > 0
                                ? `${item.product.stock} in stock`
                                : 'Out of stock'}
                            </span>
                            {item.product.sale && (
                              <Link
                                href={`/sale/${item.product.sale.slug}`}
                                className="rounded-full px-2 py-0.5 text-[10px] font-bold text-white"
                                style={{ backgroundColor: item.product.sale.themeColor || '#ff6a00' }}
                              >
                                {item.product.sale.title}
                              </Link>
                            )}
                          </div>
                        </div>
                      </div>

                      {/* Mobile Price / Qty / Subtotal bar; Desktop individual grid columns */}
                      <div className="flex flex-wrap items-center justify-between gap-3 md:contents">
                        {/* Price */}
                        <div className="text-sm font-bold text-slate-900">
                          <span className="block text-[10px] font-medium uppercase text-slate-400 md:hidden">
                            Price
                          </span>
                          <div>Rs. {unitPrice.toLocaleString()}</div>
                          {hasDiscount && (
                            <div className="text-[11px] font-normal text-slate-400 line-through">
                              Rs. {origPrice.toLocaleString()}
                            </div>
                          )}
                        </div>

                        {/* Qty Stepper Box */}
                        <div>
                          <span className="mb-1 block text-[10px] font-medium uppercase text-slate-400 md:hidden">
                            Qty
                          </span>
                          <div className="inline-flex h-10 items-center overflow-hidden rounded-lg bg-[#F5F7FF] border border-blue-100 px-1.5">
                            <span className="w-7 text-center text-xs font-bold text-[#0B1220]">
                              {item.quantity}
                            </span>
                            <div className="flex flex-col">
                              <button
                                type="button"
                                disabled={isBusy || item.quantity >= item.product.stock}
                                onClick={() => updateQty(item.product._id, item.quantity + 1)}
                                className="px-1 text-slate-500 hover:text-[#0B4392] disabled:opacity-30"
                                aria-label="Increase quantity"
                              >
                                <ChevronUp className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => updateQty(item.product._id, item.quantity - 1)}
                                className="px-1 text-slate-500 hover:text-[#0B4392] disabled:opacity-30"
                                aria-label="Decrease quantity"
                              >
                                <ChevronDown className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          </div>
                        </div>

                        {/* Line Subtotal */}
                        <div className="text-sm font-bold text-slate-900">
                          <span className="block text-[10px] font-medium uppercase text-slate-400 md:hidden">
                            Subtotal
                          </span>
                          Rs. {(item.lineTotal ?? 0).toLocaleString()}
                        </div>

                        {/* Circular Action Icons (Remove + View/Edit) */}
                        <div className="flex md:flex-col items-center gap-2">
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => removeItem(item.product._id)}
                            title="Remove item"
                            aria-label="Remove item"
                            className="flex h-6 w-6 items-center justify-center rounded-full border border-slate-300 text-slate-500 transition hover:border-red-500 hover:bg-red-50 hover:text-red-600"
                          >
                            <X className="h-3.5 w-3.5" />
                          </button>
                          <Link
                            href={`/products/${item.product._id}`}
                            title="View product details"
                            aria-label="View product details"
                            className="flex h-6 w-6 items-center justify-center rounded-full border border-slate-300 text-slate-500 transition hover:border-[#0B4392] hover:bg-blue-50 hover:text-[#0B4392]"
                          >
                            <Pencil className="h-3 w-3" />
                          </Link>
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Bottom Cart Action Buttons (matching reference) */}
            <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-3">
                <Link
                  href="/products"
                  className="rounded-full border border-slate-400 bg-white px-5 py-2 text-xs font-semibold text-slate-700 transition hover:border-[#0B4392] hover:text-[#0B4392]"
                >
                  Continue Shopping
                </Link>
                <button
                  type="button"
                  onClick={clearCart}
                  className="rounded-full bg-[#04234E] px-5 py-2 text-xs font-semibold text-white transition hover:bg-[#0B4392]"
                >
                  Clear Shopping Cart
                </button>
              </div>

              <button
                type="button"
                onClick={() => loadCart(true)}
                className="inline-flex items-center gap-1.5 rounded-full bg-[#04234E] px-5 py-2 text-xs font-semibold text-white transition hover:bg-[#0B4392]"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                Update Shopping Cart
              </button>
            </div>
          </div>

          {/* Right Column: Soft Blue-Tinted Summary Panel */}
          <aside className="h-fit rounded-xl bg-[#F5F7FF] p-6 border border-blue-100/80 space-y-5">
            <h2 className="text-xl font-bold text-[#0B1220]">Summary</h2>

            {/* Collapsible Estimate Shipping */}
            <div className="border-b border-slate-200/80 pb-3">
              <button
                type="button"
                onClick={() => setShippingOpen((prev) => !prev)}
                className="flex w-full items-center justify-between text-left text-sm font-semibold text-[#0B1220]"
              >
                <span>Shipping &amp; Delivery</span>
                {shippingOpen ? (
                  <ChevronUp className="h-4 w-4 text-slate-500" />
                ) : (
                  <ChevronDown className="h-4 w-4 text-slate-500" />
                )}
              </button>
              {shippingOpen && (
                <p className="mt-2 text-xs leading-relaxed text-slate-500">
                  Enter your delivery address at checkout. Standard shipping across Pakistan is
                  confirmed before placing your order.
                </p>
              )}
            </div>

            {/* Collapsible Discount Info */}
            <div className="border-b border-slate-200/80 pb-3">
              <button
                type="button"
                onClick={() => setDiscountOpen((prev) => !prev)}
                className="flex w-full items-center justify-between text-left text-sm font-semibold text-[#0B1220]"
              >
                <span>Store &amp; Offer Discounts</span>
                {discountOpen ? (
                  <ChevronUp className="h-4 w-4 text-slate-500" />
                ) : (
                  <ChevronDown className="h-4 w-4 text-slate-500" />
                )}
              </button>
              {discountOpen && (
                <p className="mt-2 text-xs leading-relaxed text-slate-500">
                  Active product and promotional offer discounts are automatically verified and
                  applied by our server.
                </p>
              )}
            </div>

            {/* Totals Breakdown */}
            <div className="space-y-3 text-xs">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-slate-700">
                  Subtotal ({totalItems} {totalItems === 1 ? 'item' : 'items'})
                </span>
                <span className="font-bold text-slate-900">
                  Rs. {(cart.subtotal ?? 0).toLocaleString()}
                </span>
              </div>

              <div className="flex items-start justify-between gap-4">
                <div>
                  <div className="font-semibold text-slate-700">Shipping</div>
                  <p className="mt-0.5 text-[11px] text-slate-400">
                    (Standard Rate — confirmed at checkout)
                  </p>
                </div>
                <span className="font-semibold text-emerald-700 shrink-0">Free</span>
              </div>

              <div className="flex items-center justify-between border-t border-slate-200/80 pt-3">
                <span className="text-sm font-bold text-[#0B1220]">Order Total</span>
                <span className="text-lg font-extrabold text-[#0B4392]">
                  Rs. {(cart.subtotal ?? 0).toLocaleString()}
                </span>
              </div>
            </div>

            {/* Primary & Secondary CTAs */}
            <div className="space-y-2.5 pt-1">
              <Link
                href="/checkout"
                className="flex w-full items-center justify-center rounded-full bg-[#0B4392] px-5 py-3 text-sm font-semibold text-white shadow-xs transition hover:bg-[#093575]"
              >
                Proceed to Checkout
              </Link>
              <Link
                href="/offers"
                className="flex w-full items-center justify-center rounded-full border border-[#F45E0C] bg-white px-5 py-2.5 text-xs font-semibold text-[#F45E0C] transition hover:bg-orange-50"
              >
                View Active Offers
              </Link>
            </div>
          </aside>
        </div>
      )}
    </div>
  );
}
