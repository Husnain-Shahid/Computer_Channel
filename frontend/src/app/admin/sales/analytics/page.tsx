'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { apiClient, formatApiError } from '@/lib/apiClient';
import type { DailyRevenuePoint, SalesSummary } from '@/types';

export default function AdminSalesAnalyticsPage() {
  const [summary, setSummary] = useState<SalesSummary | null>(null);
  const [dailyRevenue, setDailyRevenue] = useState<DailyRevenuePoint[]>([]);
  const [err, setErr] = useState('');

  useEffect(() => {
    Promise.all([
      apiClient.get<{ summary: SalesSummary }>('/admin/sales/summary'),
      apiClient.get<{ charts: { dailyRevenue: DailyRevenuePoint[] } }>('/admin/sales/charts'),
    ])
      .then(([sRes, cRes]) => {
        setSummary(sRes.data.summary);
        setDailyRevenue(cRes.data.charts?.dailyRevenue || []);
      })
      .catch((error) => setErr(formatApiError(error)));
  }, []);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Sales &amp; Analytics</h1>
          <p className="mt-1 text-sm text-slate-500">
            Revenue performance, order volume trends, and status breakdown.
          </p>
        </div>
        <Link
          href="/admin/sales"
          className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
        >
          Manage Sale Events
        </Link>
      </div>

      {err && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {err}
        </div>
      )}

      {summary && (
        <div className="grid gap-4 sm:grid-cols-3">
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="text-xs font-semibold uppercase text-slate-500">Total Revenue</div>
            <div className="mt-2 text-2xl font-bold text-blue-700">
              Rs. {(summary.totalRevenue ?? 0).toLocaleString()}
            </div>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="text-xs font-semibold uppercase text-slate-500">Completed / Active Orders</div>
            <div className="mt-2 text-2xl font-bold text-slate-900">{summary.totalOrders}</div>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="text-xs font-semibold uppercase text-slate-500">Average Order Value</div>
            <div className="mt-2 text-2xl font-bold text-[#F45E0C]">
              Rs. {(summary.averageOrderValue ?? 0).toLocaleString()}
            </div>
          </div>
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-2">
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <h2 className="mb-4 text-base font-bold text-slate-900">Daily Revenue (Rs.)</h2>
          {dailyRevenue.length === 0 ? (
            <div className="flex h-64 items-center justify-center text-sm text-slate-400">
              No revenue data available yet.
            </div>
          ) : (
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={dailyRevenue}>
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
          <h2 className="mb-4 text-base font-bold text-slate-900">Daily Order Volume</h2>
          {dailyRevenue.length === 0 ? (
            <div className="flex h-64 items-center justify-center text-sm text-slate-400">
              No order trend data available yet.
            </div>
          ) : (
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={dailyRevenue}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="date" tick={{ fontSize: 11, fill: '#64748b' }} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#64748b' }} />
                  <Tooltip />
                  <Line
                    type="monotone"
                    dataKey="orders"
                    stroke="#f45e0c"
                    strokeWidth={2.5}
                    dot={{ r: 4 }}
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>
      </div>

      {summary && Object.keys(summary.ordersByStatus).length > 0 && (
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <h2 className="mb-4 text-base font-bold text-slate-900">Orders by Status</h2>
          <div className="flex flex-wrap gap-3">
            {Object.entries(summary.ordersByStatus).map(([status, count]) => (
              <div
                key={status}
                className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm"
              >
                <span className="text-slate-500">{status}:</span>{' '}
                <strong className="text-slate-900">{count}</strong>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
