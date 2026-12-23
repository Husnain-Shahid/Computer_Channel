'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  AlertTriangle,
  CheckCircle2,
  Copy,
  ExternalLink,
  Pause,
  Pencil,
  Play,
  Plus,
  RefreshCw,
  Search,
  StopCircle,
  Tag,
  Trash2,
  X,
} from 'lucide-react';
import { apiClient, formatApiError } from '@/lib/apiClient';
import { formatEndsIn, formatPKT } from '@/lib/offerUtils';
import type { Offer, SaleStatus } from '@/types';

type StatusTab = 'all' | SaleStatus;

interface OffersResponse {
  offers: Offer[];
  statusCounts: Record<StatusTab, number>;
  summary: {
    liveCount: number;
    scheduledCount: number;
    unitsSold30d: number;
    revenue30d: number;
  };
  pagination: {
    page: number;
    limit: number;
    total: number;
    pages: number;
  };
}

const STATUS_BADGE: Record<SaleStatus, string> = {
  live: 'bg-emerald-100 text-emerald-800',
  scheduled: 'bg-blue-100 text-blue-800',
  paused: 'bg-amber-100 text-amber-800',
  ended: 'bg-slate-200 text-slate-700',
};

export default function AdminOffersPage() {
  const router = useRouter();

  const [offers, setOffers] = useState<Offer[]>([]);
  const [counts, setCounts] = useState<Record<StatusTab, number>>({
    all: 0,
    live: 0,
    scheduled: 0,
    ended: 0,
    paused: 0,
  });
  const [summary, setSummary] = useState({
    liveCount: 0,
    scheduledCount: 0,
    unitsSold30d: 0,
    revenue30d: 0,
  });
  const [pagination, setPagination] = useState({ page: 1, limit: 20, total: 0, pages: 1 });

  const [tab, setTab] = useState<StatusTab>('all');
  const [q, setQ] = useState('');
  const [sort, setSort] = useState('newest');
  const [page, setPage] = useState(1);

  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [toast, setToast] = useState<{ text: string; viewSlug?: string } | null>(null);
  const [err, setErr] = useState('');

  const [confirmModal, setConfirmModal] = useState<{
    type: 'delete' | 'end_now';
    offer: Offer;
  } | null>(null);

  const loadOffers = useCallback(async () => {
    setLoading(true);
    setErr('');
    try {
      const res = await apiClient.get<OffersResponse>('/admin/offers', {
        params: {
          status: tab === 'all' ? '' : tab,
          q: q.trim(),
          sort,
          page,
          limit: 20,
        },
      });
      setOffers(res.data.offers || []);
      setCounts(
        res.data.statusCounts || { all: 0, live: 0, scheduled: 0, ended: 0, paused: 0 }
      );
      setSummary(
        res.data.summary || {
          liveCount: 0,
          scheduledCount: 0,
          unitsSold30d: 0,
          revenue30d: 0,
        }
      );
      setPagination(res.data.pagination || { page: 1, limit: 20, total: 0, pages: 1 });
    } catch (error) {
      setErr(formatApiError(error, 'Failed to load offers'));
    } finally {
      setLoading(false);
    }
  }, [tab, q, sort, page]);

  useEffect(() => {
    loadOffers();
  }, [loadOffers]);

  const handleToggleActive = async (offer: Offer) => {
    setBusyId(offer._id);
    setErr('');
    try {
      await apiClient.put(`/admin/offers/${offer._id}`, { isActive: !offer.isActive });
      setToast({
        text: offer.isActive ? `"${offer.title}" paused.` : `"${offer.title}" resumed.`,
        viewSlug: !offer.isActive ? offer.slug : undefined,
      });
      await loadOffers();
    } catch (error) {
      setErr(formatApiError(error));
    } finally {
      setBusyId(null);
    }
  };

  const handleDuplicate = async (offer: Offer) => {
    setBusyId(offer._id);
    setErr('');
    try {
      const res = await apiClient.post<{ offer: Offer }>(`/admin/offers/${offer._id}/duplicate`);
      router.push(`/admin/offers/${res.data.offer._id}/edit`);
    } catch (error) {
      setErr(formatApiError(error));
      setBusyId(null);
    }
  };

  const executeConfirm = async () => {
    if (!confirmModal) return;
    const { type, offer } = confirmModal;
    setBusyId(offer._id);
    setConfirmModal(null);
    setErr('');
    try {
      if (type === 'end_now') {
        await apiClient.post(`/admin/offers/${offer._id}/end-now`);
        setToast({ text: `"${offer.title}" ended immediately.` });
      } else {
        await apiClient.delete(`/admin/offers/${offer._id}`);
        setToast({ text: `"${offer.title}" deleted.` });
      }
      await loadOffers();
    } catch (error) {
      setErr(formatApiError(error));
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold text-slate-900">
            <Tag className="h-6 w-6 text-[#0B4392]" />
            Promotional Offers
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Manage store-wide and product-specific offers, track 30-day revenue, and preview discount conflicts.
          </p>
        </div>

        <Link
          href="/admin/offers/new"
          className="inline-flex items-center gap-1.5 rounded-xl bg-[#F45E0C] px-4 py-2.5 text-xs font-semibold text-white shadow-xs hover:bg-[#D94E04]"
        >
          <Plus className="h-4 w-4" />
          Create Offer
        </Link>
      </div>

      {/* Summary Cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="text-xs font-semibold uppercase text-slate-500">Live Offers</div>
          <div className="mt-2 text-2xl font-extrabold text-emerald-700">
            {summary.liveCount}
          </div>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="text-xs font-semibold uppercase text-slate-500">Scheduled</div>
          <div className="mt-2 text-2xl font-extrabold text-[#0B4392]">
            {summary.scheduledCount}
          </div>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="text-xs font-semibold uppercase text-slate-500">
            Units Sold on Offers (30d)
          </div>
          <div className="mt-2 text-2xl font-extrabold text-slate-900">
            {summary.unitsSold30d.toLocaleString()}
          </div>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="text-xs font-semibold uppercase text-slate-500">
            Offer Revenue (30d)
          </div>
          <div className="mt-2 text-2xl font-extrabold text-[#F45E0C]">
            Rs. {summary.revenue30d.toLocaleString()}
          </div>
        </div>
      </div>

      {/* Toasts */}
      {toast && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
          <span className="flex items-center gap-2 font-medium">
            <CheckCircle2 className="h-4 w-4" />
            {toast.text}
          </span>
          <div className="flex items-center gap-3">
            {toast.viewSlug && (
              <Link
                href={`/offers/${toast.viewSlug}`}
                target="_blank"
                className="text-xs font-bold text-[#0B4392] underline"
              >
                View on store
              </Link>
            )}
            <button type="button" onClick={() => setToast(null)}>
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}

      {err && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          <span>{err}</span>
          <button
            type="button"
            onClick={loadOffers}
            className="inline-flex items-center gap-1 rounded-lg bg-white px-3 py-1 text-xs font-semibold text-red-700 border border-red-200"
          >
            <RefreshCw className="h-3 w-3" />
            Retry
          </button>
        </div>
      )}

      {/* Status Tabs + Search & Sort */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex gap-1.5 overflow-x-auto pb-1">
          {(['all', 'live', 'scheduled', 'ended', 'paused'] as StatusTab[]).map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => {
                setTab(st);
                setPage(1);
              }}
              className={`shrink-0 rounded-xl px-3.5 py-2 text-xs font-semibold capitalize transition ${
                tab === st
                  ? 'bg-[#0B4392] text-white shadow-xs'
                  : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
              }`}
            >
              {st} ({counts[st] ?? 0})
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative flex-1 sm:w-56">
            <Search className="absolute left-3 top-2.5 h-3.5 w-3.5 text-slate-400" />
            <input
              type="text"
              value={q}
              onChange={(e) => {
                setQ(e.target.value);
                setPage(1);
              }}
              placeholder="Search title or slug..."
              className="w-full rounded-lg border border-slate-200 bg-white pl-8 pr-3 py-2 text-xs focus:border-[#0B4392] focus:outline-none"
            />
          </div>

          <select
            value={sort}
            onChange={(e) => {
              setSort(e.target.value);
              setPage(1);
            }}
            className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700"
          >
            <option value="newest">Sort: Newest</option>
            <option value="ending_soon">Sort: Ending soon</option>
            <option value="biggest_discount">Sort: Biggest discount</option>
          </select>
        </div>
      </div>

      {/* Table / Mobile Cards */}
      {loading ? (
        <div className="space-y-3">
          {[1, 2, 3].map((n) => (
            <div key={n} className="h-20 animate-pulse rounded-2xl bg-slate-200/70" />
          ))}
        </div>
      ) : offers.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-12 text-center">
          <Tag className="mx-auto h-10 w-10 text-slate-300" />
          <h2 className="mt-3 text-base font-bold text-slate-900">No offers found</h2>
          <p className="mt-1 text-xs text-slate-500">
            Create a promotional offer to highlight store-wide or selected hardware discounts.
          </p>
          <Link
            href="/admin/offers/new"
            className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-[#0B4392] px-5 py-2.5 text-xs font-semibold text-white hover:bg-[#093575]"
          >
            <Plus className="h-4 w-4" />
            Create your first offer
          </Link>
        </div>
      ) : (
        <>
          {/* Desktop Table */}
          <div className="hidden md:block rounded-2xl border border-slate-200 bg-white shadow-xs overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-xs uppercase text-slate-500">
                  <th className="px-5 py-3.5">Offer</th>
                  <th className="px-4 py-3.5">Discount</th>
                  <th className="px-4 py-3.5">Status</th>
                  <th className="px-4 py-3.5">Schedule (PKT)</th>
                  <th className="px-4 py-3.5">Products</th>
                  <th className="px-4 py-3.5">Units Sold</th>
                  <th className="px-4 py-3.5">Revenue</th>
                  <th className="px-5 py-3.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {offers.map((offer) => {
                  const st = offer.status || 'ended';
                  const isBusy = busyId === offer._id;
                  const canViewOnStore = st === 'live' || st === 'scheduled';
                  return (
                    <tr key={offer._id} className={isBusy ? 'opacity-60' : 'hover:bg-slate-50/70'}>
                      <td className="px-5 py-4">
                        <div className="font-bold text-slate-900">{offer.title}</div>
                        {offer.slug && (
                          <div className="text-xs text-slate-500">/offers/{offer.slug}</div>
                        )}
                      </td>
                      <td className="px-4 py-4 font-extrabold text-[#F45E0C]">
                        {offer.discountPercentage}%
                      </td>
                      <td className="px-4 py-4">
                        <span
                          className={`inline-block rounded-full px-2.5 py-0.5 text-xs font-bold capitalize ${STATUS_BADGE[st]}`}
                        >
                          {st}
                        </span>
                      </td>
                      <td className="px-4 py-4 text-xs text-slate-600">
                        <div>{formatPKT(offer.startDate)}</div>
                        <div>{formatPKT(offer.endDate)}</div>
                        {st === 'live' && (
                          <div className="mt-0.5 font-semibold text-emerald-700">
                            {formatEndsIn(offer.endDate)}
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-4 text-xs font-semibold text-slate-700">
                        {offer.productCount === null ? 'All products' : `${offer.productCount} items`}
                      </td>
                      <td className="px-4 py-4 font-semibold text-slate-800">
                        {offer.stats?.unitsSold ?? 0}
                      </td>
                      <td className="px-4 py-4 font-semibold text-slate-800">
                        Rs. {(offer.stats?.revenue ?? 0).toLocaleString()}
                      </td>
                      <td className="px-5 py-4">
                        <div className="flex items-center justify-end gap-1.5">
                          <Link
                            href={`/admin/offers/${offer._id}/edit`}
                            title="Edit offer"
                            className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100 hover:text-blue-700"
                          >
                            <Pencil className="h-4 w-4" />
                          </Link>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleToggleActive(offer)}
                            title={offer.isActive ? 'Pause' : 'Resume'}
                            className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100"
                          >
                            {offer.isActive ? (
                              <Pause className="h-4 w-4 text-amber-600" />
                            ) : (
                              <Play className="h-4 w-4 text-emerald-600" />
                            )}
                          </button>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleDuplicate(offer)}
                            title="Duplicate"
                            className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100"
                          >
                            <Copy className="h-4 w-4" />
                          </button>
                          {st !== 'ended' && (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => setConfirmModal({ type: 'end_now', offer })}
                              title="End now"
                              className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-orange-50 hover:text-[#F45E0C]"
                            >
                              <StopCircle className="h-4 w-4" />
                            </button>
                          )}
                          {offer.slug && (
                            <Link
                              href={`/offers/${offer.slug}`}
                              target="_blank"
                              aria-disabled={!canViewOnStore}
                              onClick={(e) => {
                                if (!canViewOnStore) e.preventDefault();
                              }}
                              title={
                                canViewOnStore
                                  ? 'View on store'
                                  : 'Unavailable while paused or ended'
                              }
                              className={`rounded-lg border border-slate-200 p-1.5 ${
                                canViewOnStore
                                  ? 'text-blue-700 hover:bg-blue-50'
                                  : 'cursor-not-allowed text-slate-300'
                              }`}
                            >
                              <ExternalLink className="h-4 w-4" />
                            </Link>
                          )}
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => setConfirmModal({ type: 'delete', offer })}
                            title="Delete"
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

          {/* Mobile Cards */}
          <div className="space-y-3 md:hidden">
            {offers.map((offer) => {
              const st = offer.status || 'ended';
              return (
                <div
                  key={offer._id}
                  className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs space-y-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="font-bold text-slate-900">{offer.title}</div>
                      <div className="text-xs text-slate-500">
                        {offer.discountPercentage}% OFF •{' '}
                        {offer.productCount === null ? 'All products' : `${offer.productCount} items`}
                      </div>
                    </div>
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold capitalize ${STATUS_BADGE[st]}`}
                    >
                      {st}
                    </span>
                  </div>
                  <div className="flex justify-between text-xs text-slate-500">
                    <span>Units: {offer.stats?.unitsSold ?? 0}</span>
                    <span>Rev: Rs. {(offer.stats?.revenue ?? 0).toLocaleString()}</span>
                  </div>
                  <div className="flex flex-wrap gap-2 border-t border-slate-100 pt-2.5 text-xs">
                    <Link
                      href={`/admin/offers/${offer._id}/edit`}
                      className="rounded-lg border border-slate-200 px-3 py-1.5 font-semibold"
                    >
                      Edit
                    </Link>
                    <button
                      type="button"
                      onClick={() => handleToggleActive(offer)}
                      className="rounded-lg border border-slate-200 px-3 py-1.5 font-semibold"
                    >
                      {offer.isActive ? 'Pause' : 'Resume'}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDuplicate(offer)}
                      className="rounded-lg border border-slate-200 px-3 py-1.5 font-semibold"
                    >
                      Duplicate
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmModal({ type: 'delete', offer })}
                      className="rounded-lg border border-red-200 px-3 py-1.5 font-semibold text-red-600"
                    >
                      Delete
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          {pagination.pages > 1 && (
            <div className="flex items-center justify-center gap-3 pt-2 text-xs">
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 font-semibold disabled:opacity-40"
              >
                Previous
              </button>
              <span className="text-slate-600">
                Page {page} of {pagination.pages}
              </span>
              <button
                type="button"
                disabled={page >= pagination.pages}
                onClick={() => setPage((p) => Math.min(pagination.pages, p + 1))}
                className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 font-semibold disabled:opacity-40"
              >
                Next
              </button>
            </div>
          )}
        </>
      )}

      {/* Confirmation Modal */}
      {confirmModal && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4"
        >
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl space-y-4">
            <div className="flex items-center gap-2.5 text-red-600">
              <AlertTriangle className="h-5 w-5" />
              <h3 className="text-base font-bold text-slate-900">
                {confirmModal.type === 'end_now'
                  ? `End "${confirmModal.offer.title}" now?`
                  : `Delete "${confirmModal.offer.title}"?`}
              </h3>
            </div>
            <p className="text-sm text-slate-600">
              Customers will immediately lose this discount on the storefront and in their carts.
            </p>
            <div className="flex justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setConfirmModal(null)}
                className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-700"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={executeConfirm}
                className="rounded-xl bg-red-600 px-4 py-2 text-xs font-semibold text-white hover:bg-red-700"
              >
                {confirmModal.type === 'end_now' ? 'End Offer Now' : 'Delete Offer'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
