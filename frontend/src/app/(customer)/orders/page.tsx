'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { ArrowRight, Package } from 'lucide-react';
import { apiClient, formatApiError } from '@/lib/apiClient';
import type { Order } from '@/types';

export default function CustomerOrdersPage() {
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadOrders = async () => {
    setLoading(true);
    try {
      const res = await apiClient.get<{ orders: Order[] }>('/orders/my');
      setOrders(res.data.orders || []);
    } catch (err) {
      setError(formatApiError(err, 'Failed to load orders'));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    let active = true;
    apiClient
      .get<{ orders: Order[] }>('/orders/my')
      .then((res) => {
        if (active) setOrders(res.data.orders || []);
      })
      .catch((err) => {
        if (active) setError(formatApiError(err, 'Failed to load orders'));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const handleCancel = async (id: string) => {
    setError('');
    try {
      await apiClient.put(`/orders/${id}/cancel`, {});
      await loadOrders();
    } catch (err) {
      setError(formatApiError(err));
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-slate-200/80 pb-4">
        <div>
          <div className="font-mono text-[11px] font-semibold uppercase tracking-[0.2em] text-[#0B4392]">
            Order Tracking &amp; Invoices
          </div>
          <h1 className="mt-1 font-display text-3xl font-bold tracking-tight text-[#0B1220]">
            My Order History
          </h1>
        </div>
        <Link
          href="/products"
          className="inline-flex items-center gap-1.5 rounded-full bg-[#0B4392] px-5 py-2 text-xs font-bold text-white transition hover:bg-[#F45E0C]"
        >
          Browse Store <ArrowRight className="h-3.5 w-3.5" />
        </Link>
      </div>

      {error && (
        <div className="rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      {loading ? (
        <div className="h-48 animate-pulse rounded-3xl bg-slate-200/70" />
      ) : orders.length === 0 ? (
        <div className="rounded-3xl border border-slate-200 bg-white p-14 text-center shadow-2xs">
          <Package className="mx-auto h-10 w-10 text-slate-300" />
          <p className="mt-3 font-display text-lg font-bold text-[#0B1220]">
            No orders placed yet
          </p>
          <p className="mt-1 text-sm text-slate-500">
            Explore verified hardware and place your first order.
          </p>
          <Link
            href="/products"
            className="mt-5 inline-block rounded-full bg-[#F45E0C] px-6 py-2.5 text-xs font-bold text-white"
          >
            Start Shopping
          </Link>
        </div>
      ) : (
        <div className="space-y-3 md:space-y-0">
          {/* Mobile stacked order cards */}
          <div className="space-y-3 md:hidden">
            {orders.map((order) => (
              <div
                key={order._id}
                className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs space-y-3"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="font-mono text-sm font-bold text-[#0B1220]">
                      {order.orderNumber}
                    </div>
                    <div className="mt-0.5 text-xs text-slate-500">
                      {new Date(order.createdAt).toLocaleDateString()} · {order.items?.length ?? 0} item(s)
                    </div>
                  </div>
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                      order.status === 'Delivered'
                        ? 'bg-emerald-50 text-emerald-700'
                        : order.status === 'Cancelled'
                          ? 'bg-red-50 text-red-700'
                          : 'bg-blue-50 text-[#0B4392]'
                    }`}
                  >
                    {order.status}
                  </span>
                </div>

                <div className="flex items-center justify-between border-t border-slate-100 pt-2.5">
                  <div className="font-display text-base font-bold text-[#0B1220]">
                    Rs. {(order.totalAmount ?? 0).toLocaleString()}
                  </div>
                  <div className="flex items-center gap-2">
                    <Link
                      href={`/orders/${order._id}`}
                      className="rounded-full border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:border-[#0B4392] hover:text-[#0B4392]"
                    >
                      Track / Invoice
                    </Link>
                    {order.status === 'Pending' && (
                      <button
                        type="button"
                        onClick={() => handleCancel(order._id)}
                        className="rounded-full border border-red-200 bg-red-50 px-3 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-100"
                      >
                        Cancel
                      </button>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>

          {/* Desktop & Tablet Table */}
          <div className="hidden md:block overflow-x-auto rounded-3xl border border-slate-200 bg-white p-6 shadow-xs">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 font-mono text-[11px] uppercase tracking-wider text-slate-400">
                  <th className="py-3">Order #</th>
                  <th className="py-3">Date</th>
                  <th className="py-3">Items</th>
                  <th className="py-3">Total</th>
                  <th className="py-3">Status</th>
                  <th className="py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {orders.map((order) => (
                  <tr key={order._id} className="border-b border-slate-100 last:border-b-0">
                    <td className="py-3.5 font-mono font-bold text-[#0B1220]">
                      {order.orderNumber}
                    </td>
                    <td className="py-3.5 text-slate-500">
                      {new Date(order.createdAt).toLocaleDateString()}
                    </td>
                    <td className="py-3.5 text-slate-600">{order.items?.length ?? 0} item(s)</td>
                    <td className="py-3.5 font-display font-bold text-[#0B1220]">
                      Rs. {(order.totalAmount ?? 0).toLocaleString()}
                    </td>
                    <td className="py-3.5">
                      <span
                        className={`rounded-full px-3 py-0.5 text-xs font-semibold ${
                          order.status === 'Delivered'
                            ? 'bg-emerald-50 text-emerald-700'
                            : order.status === 'Cancelled'
                              ? 'bg-red-50 text-red-700'
                              : 'bg-blue-50 text-[#0B4392]'
                        }`}
                      >
                        {order.status}
                      </span>
                    </td>
                    <td className="py-3.5 text-right">
                      <div className="inline-flex gap-2">
                        <Link
                          href={`/orders/${order._id}`}
                          className="rounded-full border border-slate-200 px-3.5 py-1.5 text-xs font-semibold text-slate-700 transition hover:border-[#0B4392] hover:text-[#0B4392]"
                        >
                          Track / Invoice
                        </Link>
                        {order.status === 'Pending' && (
                          <button
                            type="button"
                            onClick={() => handleCancel(order._id)}
                            className="rounded-full border border-red-200 bg-red-50 px-3.5 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-100"
                          >
                            Cancel
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
