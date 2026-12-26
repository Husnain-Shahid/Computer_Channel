'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  AlertTriangle,
  ArrowRight,
  DollarSign,
  Package,
  ShoppingBag,
  Users,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { apiClient, formatApiError } from '@/lib/apiClient';
import type { DailyRevenuePoint, DashboardSummary, SalesSummary } from '@/types';

export default function AdminDashboardPage() {
  const [dashboard, setDashboard] = useState<DashboardSummary | null>(null);
  const [sales, setSales] = useState<SalesSummary | null>(null);
  const [chartData, setChartData] = useState<DailyRevenuePoint[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    Promise.all([
      apiClient.get<{ dashboard: DashboardSummary }>('/admin/dashboard'),
      apiClient.get<{ summary: SalesSummary }>('/admin/sales/summary'),
      apiClient.get<{ charts: { dailyRevenue: DailyRevenuePoint[] } }>('/admin/sales/charts'),
    ])
      .then(([dRes, sRes, cRes]) => {
        if (!active) return;
        setDashboard(dRes.data.dashboard);
        setSales(sRes.data.summary);
        setChartData(cRes.data.charts?.dailyRevenue || []);
      })
      .catch((err) => {
        if (active) setError(formatApiError(err, 'Failed to load dashboard metrics'));
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Online Store Dashboard</h1>
          <p className="mt-1 text-sm text-slate-500">
            Store performance, inventory health, and recent customer orders.
          </p>
        </div>
        <div className="flex flex-wrap gap-2.5">
          <Link
            href="/admin/products"
            className="rounded-lg bg-blue-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-800"
          >
            + Add Product
          </Link>
          <Link
            href="/admin/orders"
            className="rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            Manage Orders
          </Link>
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      {loading && !dashboard ? (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {[1, 2, 3, 4].map((n) => (
            <div key={n} className="h-28 animate-pulse rounded-2xl bg-slate-200/70" />
          ))}
        </div>
      ) : dashboard ? (
        <>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                  Online order value
                </span>
                <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-blue-50 text-blue-700">
                  <DollarSign className="h-5 w-5" />
                </span>
              </div>
              <div className="mt-3 text-2xl font-bold text-slate-900">
                Rs. {(dashboard.totalRevenue ?? 0).toLocaleString()}
              </div>
              <p className="mt-1 text-xs text-slate-500">
                Avg order: Rs. {(sales?.averageOrderValue || 0).toLocaleString()}
              </p>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                  Total Orders
                </span>
                <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-orange-50 text-[#F45E0C]">
                  <ShoppingBag className="h-5 w-5" />
                </span>
              </div>
              <div className="mt-3 text-2xl font-bold text-slate-900">
                {dashboard.totalOrders}
              </div>
              <p className="mt-1 text-xs text-amber-700 font-medium">
                {dashboard.pendingOrders} pending confirmation
              </p>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                  Catalog Products
                </span>
                <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-50 text-indigo-700">
                  <Package className="h-5 w-5" />
                </span>
              </div>
              <div className="mt-3 text-2xl font-bold text-slate-900">
                {dashboard.totalProducts}
              </div>
              <p className="mt-1 text-xs text-red-600 font-medium">
                {dashboard.lowStockCount} low / out of stock
              </p>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                  Registered Customers
                </span>
                <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700">
                  <Users className="h-5 w-5" />
                </span>
              </div>
              <div className="mt-3 text-2xl font-bold text-slate-900">
                {dashboard.totalCustomers}
              </div>
              <Link
                href="/admin/users"
                className="mt-1 inline-flex items-center gap-1 text-xs font-medium text-blue-700 hover:underline"
              >
                Manage accounts <ArrowRight className="h-3 w-3" />
              </Link>
            </div>
          </div>

          <div className="grid gap-6 lg:grid-cols-3">
            <div className="lg:col-span-2 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
              <div className="flex items-center justify-between mb-4">
                <div>
                  <h2 className="text-base font-bold text-slate-900">Online order trend</h2>
                  <p className="text-xs text-slate-500">Non-cancelled orders including pending sales</p>
                </div>
                <Link
                  href="/admin/sales"
                  className="text-xs font-semibold text-blue-700 hover:underline"
                >
                  Full Analytics →
                </Link>
              </div>

              {chartData.length === 0 ? (
                <div className="flex h-64 items-center justify-center rounded-xl border border-dashed border-slate-200 text-sm text-slate-400">
                  No sales data recorded yet. Orders will appear here automatically.
                </div>
              ) : (
                <div className="h-64 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={chartData}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                      <XAxis dataKey="date" tick={{ fontSize: 11, fill: '#64748b' }} />
                      <YAxis tick={{ fontSize: 11, fill: '#64748b' }} />
                      <Tooltip />
                      <Bar dataKey="revenue" fill="#1d4ed8" radius={[6, 6, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
              <div className="flex items-center justify-between mb-4">
                <h2 className="flex items-center gap-2 text-base font-bold text-slate-900">
                  <AlertTriangle className="h-4 w-4 text-[#F45E0C]" />
                  Low-Stock Watch
                </h2>
                <Link
                  href="/admin/inventory"
                  className="text-xs font-semibold text-blue-700 hover:underline"
                >
                  Restock →
                </Link>
              </div>

              {dashboard.lowStockProducts.length === 0 ? (
                <p className="text-sm text-slate-500">All products are above threshold.</p>
              ) : (
                <ul className="space-y-2.5">
                  {dashboard.lowStockProducts.map((p) => (
                    <li
                      key={p._id}
                      className="flex items-center justify-between rounded-xl border border-slate-100 bg-slate-50 px-3.5 py-2.5 text-sm"
                    >
                      <span className="font-medium text-slate-800 truncate pr-2">{p.name}</span>
                      <span
                        className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-semibold ${
                          p.stock === 0
                            ? 'bg-red-100 text-red-700'
                            : 'bg-amber-100 text-amber-800'
                        }`}
                      >
                        {p.stock} left
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-base font-bold text-slate-900">Recent Orders</h2>
              <Link
                href="/admin/orders"
                className="text-xs font-semibold text-blue-700 hover:underline"
              >
                View all orders →
              </Link>
            </div>
            {dashboard.recentOrders.length === 0 ? (
              <p className="text-sm text-slate-500">No orders placed yet.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead>
                    <tr className="border-b border-slate-200 text-xs uppercase text-slate-500">
                      <th className="py-2.5">Order #</th>
                      <th className="py-2.5">Customer</th>
                      <th className="py-2.5">Total</th>
                      <th className="py-2.5">Status</th>
                      <th className="py-2.5">Date</th>
                    </tr>
                  </thead>
                  <tbody>
                    {dashboard.recentOrders.map((order) => (
                      <tr key={order._id} className="border-b border-slate-100">
                        <td className="py-3 font-semibold text-slate-900">
                          {order.orderNumber || order._id}
                        </td>
                        <td className="py-3 text-slate-700">{order.customerName || 'Customer'}</td>
                        <td className="py-3 font-medium">
                          Rs. {(order.totalAmount ?? 0).toLocaleString()}
                        </td>
                        <td className="py-3">
                          <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-700">
                            {order.status}
                          </span>
                        </td>
                        <td className="py-3 text-xs text-slate-500">
                          {new Date(order.createdAt).toLocaleDateString()}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </>
      ) : null}
    </div>
  );
}
