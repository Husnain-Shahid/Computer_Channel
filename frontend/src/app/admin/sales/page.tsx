'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  BarChart3,
  Copy,
  ExternalLink,
  Flame,
  Pause,
  Pencil,
  Play,
  Plus,
  StopCircle,
  Trash2,
} from 'lucide-react';
import { apiClient, formatApiError } from '@/lib/apiClient';
import type { AdminSaleEvent, SaleStatus } from '@/types';

const STATUS_BADGE: Record<SaleStatus, string> = {
  live: 'bg-emerald-100 text-emerald-800',
  scheduled: 'bg-blue-100 text-blue-800',
  paused: 'bg-amber-100 text-amber-800',
  ended: 'bg-slate-200 text-slate-700',
};

function formatPKT(iso: string) {
  return new Date(iso).toLocaleString('en-PK', {
    timeZone: 'Asia/Karachi',
    dateStyle: 'medium',
    timeStyle: 'short',
  });
}

export default function AdminSalesListPage() {
  const [sales, setSales] = useState<AdminSaleEvent[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');

  const loadSales = async () => {
    setLoading(true);
    try {
      const res = await apiClient.get<{ sales: AdminSaleEvent[] }>('/admin/sales');
      setSales(res.data.sales || []);
    } catch (error) {
      setErr(formatApiError(error, 'Failed to load sale events'));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadSales();
  }, []);

  const handleToggleActive = async (sale: AdminSaleEvent) => {
    setErr('');
    setMsg('');
    setBusyId(sale._id);
    try {
      await apiClient.put(`/admin/sales/${sale._id}`, { isActive: !sale.isActive });
      setMsg(sale.isActive ? `"${sale.title}" paused.` : `"${sale.title}" resumed.`);
      await loadSales();
    } catch (error) {
      setErr(formatApiError(error));
    } finally {
      setBusyId(null);
    }
  };

  const handleDuplicate = async (sale: AdminSaleEvent) => {
    setErr('');
    setMsg('');
    setBusyId(sale._id);
    try {
      await apiClient.post(`/admin/sales/${sale._id}/duplicate`);
      setMsg(`Duplicated "${sale.title}" as a draft.`);
      await loadSales();
    } catch (error) {
      setErr(formatApiError(error));
    } finally {
      setBusyId(null);
    }
  };

  const handleEndNow = async (sale: AdminSaleEvent) => {
    if (!window.confirm(`End "${sale.title}" immediately?`)) return;
    setErr('');
    setMsg('');
    setBusyId(sale._id);
    try {
      await apiClient.post(`/admin/sales/${sale._id}/end-now`);
      setMsg(`"${sale.title}" ended.`);
      await loadSales();
    } catch (error) {
      setErr(formatApiError(error));
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (sale: AdminSaleEvent) => {
    if (!window.confirm(`Delete "${sale.title}" permanently? Past orders keep their snapshots.`)) {
      return;
    }
    setErr('');
    setMsg('');
    setBusyId(sale._id);
    try {
      await apiClient.delete(`/admin/sales/${sale._id}`);
      setMsg(`"${sale.title}" deleted.`);
      await loadSales();
    } catch (error) {
      setErr(formatApiError(error));
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold text-slate-900">
            <Flame className="h-6 w-6 text-[#F45E0C]" />
            Mega Sale Events
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Create Daraz 11.11-style themed sales with per-product discounts, stock caps, and live countdowns.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <Link
            href="/admin/sales/analytics"
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <BarChart3 className="h-4 w-4 text-blue-700" />
            Revenue Charts
          </Link>
          <Link
            href="/admin/sales/new"
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#F45E0C] px-4 py-2 text-xs font-semibold text-white shadow-xs hover:bg-[#D94E04]"
          >
            <Plus className="h-4 w-4" />
            Create Sale Event
          </Link>
        </div>
      </div>

      {msg && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
          {msg}
        </div>
      )}
      {err && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {err}
        </div>
      )}

      {loading ? (
        <div className="space-y-3">
          {[1, 2, 3].map((n) => (
            <div key={n} className="h-24 animate-pulse rounded-2xl bg-slate-200/70" />
          ))}
        </div>
      ) : sales.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-12 text-center">
          <Flame className="mx-auto h-10 w-10 text-slate-300" />
          <h2 className="mt-3 text-base font-bold text-slate-900">No sale events yet</h2>
          <p className="mt-1 text-xs text-slate-500">
            Launch your first themed Mega Sale Event (e.g. 11.11 Mega Sale, Eid Dhamaka, Black Friday).
          </p>
          <Link
            href="/admin/sales/new"
            className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-[#0B4392] px-5 py-2.5 text-xs font-semibold text-white hover:bg-[#093575]"
          >
            <Plus className="h-4 w-4" />
            Create First Sale
          </Link>
        </div>
      ) : (
        <div className="rounded-2xl border border-slate-200 bg-white shadow-sm overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 text-xs uppercase text-slate-500">
                <th className="px-5 py-3.5">Sale Name</th>
                <th className="px-4 py-3.5">Status</th>
                <th className="px-4 py-3.5">Window (PKT)</th>
                <th className="px-4 py-3.5">Products</th>
                <th className="px-4 py-3.5">Units Sold</th>
                <th className="px-5 py-3.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {sales.map((sale) => {
                const isBusy = busyId === sale._id;
                return (
                  <tr key={sale._id} className={isBusy ? 'opacity-60' : 'hover:bg-slate-50/70'}>
                    <td className="px-5 py-4">
                      <div className="flex items-center gap-2.5">
                        <span
                          className="h-3 w-3 shrink-0 rounded-full"
                          style={{ backgroundColor: sale.themeColor || '#ff6a00' }}
                        />
                        <div>
                          <div className="font-bold text-slate-900">{sale.title}</div>
                          <Link
                            href={`/sale/${sale.slug}`}
                            target="_blank"
                            className="inline-flex items-center gap-1 text-xs text-blue-700 hover:underline"
                          >
                            /sale/{sale.slug}
                            <ExternalLink className="h-3 w-3" />
                          </Link>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-4">
                      <span
                        className={`inline-block rounded-full px-2.5 py-0.5 text-xs font-bold capitalize ${
                          STATUS_BADGE[sale.status]
                        }`}
                      >
                        {sale.status}
                      </span>
                    </td>
                    <td className="px-4 py-4 text-xs text-slate-600">
                      <div>Start: {formatPKT(sale.startDate)}</div>
                      <div>End: {formatPKT(sale.endDate)}</div>
                    </td>
                    <td className="px-4 py-4 font-semibold text-slate-800">
                      {sale.productCount}
                    </td>
                    <td className="px-4 py-4 font-semibold text-slate-800">
                      {sale.totalSoldUnits}
                    </td>
                    <td className="px-5 py-4">
                      <div className="flex items-center justify-end gap-1.5">
                        <Link
                          href={`/admin/sales/${sale._id}/edit`}
                          title="Edit sale"
                          className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100 hover:text-blue-700"
                        >
                          <Pencil className="h-4 w-4" />
                        </Link>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleToggleActive(sale)}
                          title={sale.isActive ? 'Pause sale' : 'Resume sale'}
                          className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100"
                        >
                          {sale.isActive ? (
                            <Pause className="h-4 w-4 text-amber-600" />
                          ) : (
                            <Play className="h-4 w-4 text-emerald-600" />
                          )}
                        </button>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleDuplicate(sale)}
                          title="Duplicate sale"
                          className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100"
                        >
                          <Copy className="h-4 w-4" />
                        </button>
                        {sale.status !== 'ended' && (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleEndNow(sale)}
                            title="End now"
                            className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-orange-50 hover:text-[#F45E0C]"
                          >
                            <StopCircle className="h-4 w-4" />
                          </button>
                        )}
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleDelete(sale)}
                          title="Delete sale"
                          className="rounded-lg border border-slate-200 p-1.5 text-red-600 hover:bg-red-50"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
