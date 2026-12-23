'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  ArrowRight,
  Cpu,
  Minus,
  Plus,
  ShoppingBag,
  Trash2,
  X,
} from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { apiClient, formatApiError } from '@/lib/apiClient';
import { getCached, setCached } from '@/lib/quickCache';
import type { Cart } from '@/types';

interface CartDrawerProps {
  open: boolean;
  onClose: () => void;
}

export function CartDrawer({ open, onClose }: CartDrawerProps) {
  if (!open) return null;
  return <CartDrawerBody onClose={onClose} />;
}

function CartDrawerBody({ onClose }: { onClose: () => void }) {
  const { user } = useAuth();
  const [cart, setCart] = useState<Cart>(() => getCached<Cart>('cart:data') || { items: [], subtotal: 0 });
  const [loading, setLoading] = useState(() => !getCached<Cart>('cart:data'));
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    if (user?.role !== 'customer') return;
    let active = true;
    apiClient
      .get<{ cart: Cart }>('/cart')
      .then((res) => {
        if (!active) return;
        const next = res.data.cart || { items: [], subtotal: 0 };
        setCart(next);
        setCached('cart:data', next);
        setCached(
          'cart:count',
          next.items.reduce((s, i) => s + i.quantity, 0)
        );
      })
      .catch((err) => {
        if (active) setError(formatApiError(err, 'Unable to load cart'));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [user]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const syncCartState = (next: Cart) => {
    setCart(next);
    const count = next.items.reduce((s, i) => s + i.quantity, 0);
    setCached('cart:data', next);
    setCached('cart:count', count);
    window.dispatchEvent(new CustomEvent('cc-cart-updated', { detail: { count } }));
  };

  const handleQty = async (productId: string, nextQty: number) => {
    if (nextQty < 0) return;
    setBusyId(productId);
    setError('');
    try {
      const res =
        nextQty === 0
          ? await apiClient.delete<{ cart: Cart }>(`/cart/${productId}`)
          : await apiClient.put<{ cart: Cart }>('/cart', { productId, quantity: nextQty });
      syncCartState(res.data.cart || { items: [], subtotal: 0 });
    } catch (err) {
      setError(formatApiError(err));
    } finally {
      setBusyId(null);
    }
  };

  const totalCount = cart.items.reduce((s, i) => s + i.quantity, 0);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Shopping cart drawer"
      onClick={onClose}
      className="fixed inset-0 z-[80] flex justify-end bg-[#040c1b]/60 backdrop-blur-xs"
    >
      <aside
        onClick={(e) => e.stopPropagation()}
        className="animate-cc-fade-up flex h-full w-full max-w-md flex-col bg-white shadow-2xl"
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-200 px-6 py-5">
          <div>
            <div className="font-mono text-[10px] font-semibold uppercase tracking-widest text-[#F45E0C]">
              Live Cart
            </div>
            <h2 className="font-display text-xl font-bold text-[#0B1220]">
              Your Bag ({totalCount})
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close cart drawer"
            className="rounded-full border border-slate-200 p-2 text-slate-500 transition hover:bg-slate-100 hover:text-slate-900"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-4">
          {error && (
            <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-700">
              {error}
            </div>
          )}

          {loading ? (
            <div className="space-y-3">
              {[1, 2].map((n) => (
                <div key={n} className="h-24 animate-pulse rounded-2xl bg-slate-100" />
              ))}
            </div>
          ) : cart.items.length === 0 ? (
            <div className="flex h-full flex-col items-center justify-center py-14 text-center">
              <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-slate-50 text-slate-300">
                <ShoppingBag className="h-8 w-8" />
              </div>
              <p className="mt-4 font-display text-base font-bold text-[#0B1220]">
                Your bag is empty
              </p>
              <p className="mt-1 max-w-xs text-xs text-slate-500">
                Explore laptops, custom workstations, and accessories in our catalogue.
              </p>
              <Link
                href="/products"
                onClick={onClose}
                className="mt-5 rounded-full bg-[#0B4392] px-6 py-2.5 text-xs font-bold text-white transition hover:bg-[#F45E0C]"
              >
                Browse Hardware
              </Link>
            </div>
          ) : (
            cart.items.map((item) => {
              const unit = item.product.effectiveUnitPrice ?? item.product.price ?? 0;
              const busy = busyId === item.product._id;
              return (
                <div
                  key={item.product._id}
                  className={`flex gap-3.5 rounded-2xl border border-slate-200/80 bg-slate-50/50 p-3.5 transition ${
                    busy ? 'opacity-60' : ''
                  }`}
                >
                  <Link
                    href={`/products/${item.product._id}`}
                    onClick={onClose}
                    className="flex h-20 w-20 shrink-0 items-center justify-center rounded-xl border border-slate-100 bg-white p-1.5"
                  >
                    {item.product.images?.[0]?.url ? (
                      <img
                        src={item.product.images[0].url}
                        alt={item.product.name}
                        className="h-full w-full object-contain"
                      />
                    ) : (
                      <Cpu className="h-7 w-7 text-[#0B4392]" />
                    )}
                  </Link>

                  <div className="flex min-w-0 flex-1 flex-col justify-between">
                    <div className="flex items-start justify-between gap-2">
                      <Link
                        href={`/products/${item.product._id}`}
                        onClick={onClose}
                        className="line-clamp-2 font-display text-xs font-bold text-[#0B1220] hover:text-[#0B4392]"
                      >
                        {item.product.name}
                      </Link>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => handleQty(item.product._id, 0)}
                        aria-label="Remove item"
                        className="shrink-0 text-slate-400 transition hover:text-red-600"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>

                    <div className="mt-2 flex items-center justify-between gap-2">
                      <div className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-white px-1.5 py-0.5">
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => handleQty(item.product._id, item.quantity - 1)}
                          aria-label="Decrease quantity"
                          className="p-1 text-slate-600 hover:text-[#0B4392] disabled:opacity-40"
                        >
                          <Minus className="h-3 w-3" />
                        </button>
                        <span className="min-w-5 text-center font-mono text-xs font-bold">
                          {item.quantity}
                        </span>
                        <button
                          type="button"
                          disabled={busy || item.quantity >= item.product.stock}
                          onClick={() => handleQty(item.product._id, item.quantity + 1)}
                          aria-label="Increase quantity"
                          className="p-1 text-slate-600 hover:text-[#0B4392] disabled:opacity-40"
                        >
                          <Plus className="h-3 w-3" />
                        </button>
                      </div>

                      <div className="text-right">
                        <div className="font-display text-sm font-bold text-[#0B1220]">
                          Rs. {(item.lineTotal ?? unit * item.quantity).toLocaleString()}
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Footer */}
        {cart.items.length > 0 && (
          <div className="border-t border-slate-200 bg-slate-50 px-6 py-5 space-y-3">
            <div className="flex items-center justify-between">
              <span className="font-mono text-xs uppercase tracking-wider text-slate-500">
                Subtotal
              </span>
              <span className="font-display text-2xl font-bold text-[#0B4392]">
                Rs. {(cart.subtotal ?? 0).toLocaleString()}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <Link
                href="/cart"
                onClick={onClose}
                className="flex items-center justify-center rounded-full border border-slate-300 bg-white px-4 py-2.5 text-xs font-bold text-slate-800 transition hover:border-[#0B4392] hover:text-[#0B4392]"
              >
                Full Cart Page
              </Link>
              <Link
                href="/checkout"
                onClick={onClose}
                className="flex items-center justify-center gap-1.5 rounded-full bg-[#F45E0C] px-4 py-2.5 text-xs font-bold text-white shadow-sm transition hover:bg-[#D94E04]"
              >
                Checkout <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>
          </div>
        )}
      </aside>
    </div>
  );
}
