'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { ArrowRight, MapPin, Package, ShoppingCart, UserCheck } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { apiClient, formatApiError } from '@/lib/apiClient';
import type { Cart, Order } from '@/types';

export default function CustomerDashboardPage() {
  const { user } = useAuth();
  const [orders, setOrders] = useState<Order[]>([]);
  const [cart, setCart] = useState<Cart>({ items: [], subtotal: 0 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    Promise.all([
      apiClient.get<{ orders: Order[] }>('/orders/my'),
      apiClient.get<{ cart: Cart }>('/cart'),
    ])
      .then(([oRes, cRes]) => {
        setOrders(oRes.data.orders || []);
        setCart(cRes.data.cart || { items: [], subtotal: 0 });
      })
      .catch((err) => setError(formatApiError(err)))
      .finally(() => setLoading(false));
  }, []);

  const activeOrders = orders.filter(
    (o) => !['Delivered', 'Cancelled'].includes(o.status)
  ).length;
  const cartItemsCount = cart.items.reduce((sum, item) => sum + item.quantity, 0);

  return (
    <div className="space-y-6">
      <div className="relative overflow-hidden rounded-3xl bg-[#041229] p-6 text-white shadow-lg sm:p-8">
        <div className="relative z-10 flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="font-mono text-[10px] font-semibold uppercase tracking-[0.22em] text-[#F45E0C]">
              Customer Portal
            </div>
            <h1 className="mt-1 font-display text-2xl font-bold tracking-tight sm:text-3xl">
              Welcome back, {user?.name || 'Customer'}
            </h1>
            <p className="mt-1 text-xs text-slate-300 sm:text-sm">
              Manage your cart, track deliveries, and update your shipping profile.
            </p>
          </div>
          <div className="flex flex-wrap gap-2.5">
            <Link
              href="/products"
              className="rounded-full bg-[#F45E0C] px-5 py-2.5 text-xs font-bold text-white transition hover:bg-[#D94E04]"
            >
              Browse Catalogue
            </Link>
            <Link
              href="/profile"
              className="rounded-full border border-white/20 bg-white/10 px-5 py-2.5 text-xs font-semibold text-white transition hover:bg-white/20"
            >
              Edit Profile
            </Link>
          </div>
        </div>
      </div>

      {error && (
        <div className="rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4">
        <Link
          href="/orders"
          className="rounded-2xl sm:rounded-3xl border border-slate-200 bg-white p-4 sm:p-6 shadow-xs transition hover:border-[#0B4392]/40 hover:shadow-md"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="font-mono text-[10px] sm:text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              Total Orders
            </span>
            <Package className="h-4 w-4 sm:h-5 sm:w-5 text-[#0B4392]" />
          </div>
          <div className="mt-2 sm:mt-3 font-display text-2xl sm:text-3xl font-bold text-[#0B1220]">
            {orders.length}
          </div>
          <p className="mt-1 text-xs font-semibold text-[#0B4392]">
            {activeOrders} currently active
          </p>
        </Link>

        <Link
          href="/cart"
          className="rounded-2xl sm:rounded-3xl border border-slate-200 bg-white p-4 sm:p-6 shadow-xs transition hover:border-[#0B4392]/40 hover:shadow-md"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="font-mono text-[10px] sm:text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              Shopping Cart
            </span>
            <ShoppingCart className="h-4 w-4 sm:h-5 sm:w-5 text-[#F45E0C]" />
          </div>
          <div className="mt-2 sm:mt-3 font-display text-2xl sm:text-3xl font-bold text-[#0B1220]">
            {cartItemsCount} item(s)
          </div>
          <p className="mt-1 truncate font-mono text-[11px] sm:text-xs text-slate-500">
            Subtotal: Rs. {(cart.subtotal ?? 0).toLocaleString()}
          </p>
        </Link>

        <Link
          href="/profile"
          className="col-span-2 sm:col-span-1 rounded-2xl sm:rounded-3xl border border-slate-200 bg-white p-4 sm:p-6 shadow-xs transition hover:border-[#0B4392]/40 hover:shadow-md"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="font-mono text-[10px] sm:text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              Saved Address
            </span>
            <MapPin className="h-4 w-4 sm:h-5 sm:w-5 text-emerald-600" />
          </div>
          <div className="mt-2 sm:mt-3 truncate font-display text-sm sm:text-base font-bold text-[#0B1220]">
            {user?.address?.city
              ? `${user.address.street || ''}, ${user.address.city}`
              : 'Not set yet'}
          </div>
          <p className="mt-1 inline-flex items-center gap-1 text-xs font-semibold text-[#0B4392]">
            <UserCheck className="h-3.5 w-3.5" /> Update details
          </p>
        </Link>
      </div>

      <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-xs">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="font-display text-lg font-bold text-[#0B1220]">Recent Orders</h2>
          <Link
            href="/orders"
            className="inline-flex items-center gap-1 text-xs font-bold text-[#0B4392] hover:text-[#F45E0C]"
          >
            View all orders <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>

        {loading ? (
          <div className="h-24 animate-pulse rounded-2xl bg-slate-100" />
        ) : orders.length === 0 ? (
          <p className="text-sm text-slate-500">You have not placed any orders yet.</p>
        ) : (
          <div className="space-y-2.5">
            {orders.slice(0, 5).map((o) => (
              <Link
                key={o._id}
                href={`/orders/${o._id}`}
                className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-100 bg-slate-50 px-4 py-3 text-sm transition hover:border-blue-200 hover:bg-blue-50/40"
              >
                <div>
                  <strong className="font-mono text-[#0B1220]">{o.orderNumber}</strong>
                  <span className="ml-2 font-mono text-xs text-slate-500">
                    {new Date(o.createdAt).toLocaleDateString()}
                  </span>
                </div>
                <div className="flex items-center gap-3">
                  <span className="font-display font-bold text-[#0B1220]">
                    Rs. {(o.totalAmount ?? 0).toLocaleString()}
                  </span>
                  <span className="rounded-full bg-blue-100 px-2.5 py-0.5 text-xs font-semibold text-[#0B4392]">
                    {o.status}
                  </span>
                </div>
              </Link>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
