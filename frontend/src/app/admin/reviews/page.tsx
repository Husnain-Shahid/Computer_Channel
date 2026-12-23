'use client';

import { useEffect, useState } from 'react';
import { Check, EyeOff, Trash2 } from 'lucide-react';
import { apiClient, formatApiError } from '@/lib/apiClient';
import type { Review } from '@/types';

export default function AdminReviewsPage() {
  const [reviews, setReviews] = useState<Review[]>([]);
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');

  const loadReviews = async () => {
    try {
      const res = await apiClient.get<{ reviews: Review[] }>('/admin/reviews');
      setReviews(res.data.reviews || []);
    } catch (error) {
      setErr(formatApiError(error));
    }
  };

  useEffect(() => {
    loadReviews();
  }, []);

  const handleModerate = async (
    id: string,
    update: { isApproved?: boolean; isHidden?: boolean }
  ) => {
    setErr('');
    setMsg('');
    try {
      await apiClient.put(`/admin/reviews/${id}`, update);
      setMsg('Review moderation status updated.');
      await loadReviews();
    } catch (error) {
      setErr(formatApiError(error));
    }
  };

  const handleDelete = async (id: string) => {
    setErr('');
    setMsg('');
    try {
      await apiClient.delete(`/admin/reviews/${id}`);
      setMsg('Review deleted.');
      await loadReviews();
    } catch (error) {
      setErr(formatApiError(error));
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Review Moderation</h1>
        <p className="mt-1 text-sm text-slate-500">
          Approve customer reviews before they appear publicly, hide inappropriate comments, or delete spam.
        </p>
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

      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm overflow-x-auto">
        {reviews.length === 0 ? (
          <p className="text-sm text-slate-500">No reviews submitted yet.</p>
        ) : (
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 text-xs uppercase text-slate-500">
                <th className="py-2.5">Product</th>
                <th className="py-2.5">Customer</th>
                <th className="py-2.5">Rating</th>
                <th className="py-2.5">Comment</th>
                <th className="py-2.5">State</th>
                <th className="py-2.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {reviews.map((r) => {
                const productName = typeof r.product === 'object' ? r.product?.name : 'Product';
                const userObj = typeof r.user === 'object' ? r.user : null;
                const stateLabel = r.isHidden
                  ? 'Hidden'
                  : r.isApproved
                    ? 'Approved'
                    : 'Pending';

                return (
                  <tr key={r._id} className="border-b border-slate-100">
                    <td className="py-3 font-medium text-slate-900">{productName}</td>
                    <td className="py-3 text-slate-600">{userObj?.name || userObj?.email || 'User'}</td>
                    <td className="py-3 font-semibold text-amber-600">{r.rating} / 5 ★</td>
                    <td className="py-3 max-w-xs text-slate-700">{r.comment}</td>
                    <td className="py-3">
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                          r.isHidden
                            ? 'bg-red-100 text-red-700'
                            : r.isApproved
                              ? 'bg-emerald-100 text-emerald-700'
                              : 'bg-amber-100 text-amber-800'
                        }`}
                      >
                        {stateLabel}
                      </span>
                    </td>
                    <td className="py-3 text-right">
                      <div className="inline-flex gap-2">
                        <button
                          type="button"
                          onClick={() => handleModerate(r._id, { isApproved: true, isHidden: false })}
                          className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-emerald-700"
                        >
                          <Check className="h-3.5 w-3.5" /> Approve
                        </button>
                        <button
                          type="button"
                          onClick={() => handleModerate(r._id, { isHidden: !r.isHidden })}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                        >
                          <EyeOff className="h-3.5 w-3.5" /> {r.isHidden ? 'Unhide' : 'Hide'}
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDelete(r._id)}
                          className="inline-flex items-center gap-1 rounded-lg border border-red-200 bg-red-50 px-2.5 py-1 text-xs font-semibold text-red-700 hover:bg-red-100"
                        >
                          <Trash2 className="h-3.5 w-3.5" /> Delete
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
