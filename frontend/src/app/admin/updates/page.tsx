'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { Trash2 } from 'lucide-react';
import { apiClient, formatApiError } from '@/lib/apiClient';
import type { DailyUpdate } from '@/types';

export default function AdminUpdatesPage() {
  const [updates, setUpdates] = useState<DailyUpdate[]>([]);
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');

  const loadUpdates = async () => {
    try {
      const res = await apiClient.get<{ updates: DailyUpdate[] }>('/daily-updates');
      setUpdates(res.data.updates || []);
    } catch (error) {
      setErr(formatApiError(error));
    }
  };

  useEffect(() => {
    loadUpdates();
  }, []);

  const handlePublish = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setErr('');
    setMsg('');
    try {
      await apiClient.post('/admin/daily-updates', {
        title: title.trim(),
        content: content.trim(),
      });
      setTitle('');
      setContent('');
      setMsg('Daily update published.');
      await loadUpdates();
    } catch (error) {
      setErr(formatApiError(error));
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await apiClient.delete(`/admin/daily-updates/${id}`);
      setMsg('Daily update removed.');
      await loadUpdates();
    } catch (error) {
      setErr(formatApiError(error));
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Daily Business Updates</h1>
        <p className="mt-1 text-sm text-slate-500">
          Publish new stock arrivals, price updates, and store announcements to the public website.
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

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <h2 className="mb-4 text-base font-semibold text-slate-900">Publish Update</h2>
          <form onSubmit={handlePublish} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-slate-600">Headline</label>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. RTX 5070 Shipment Arrived"
                className="mt-1 w-full rounded-lg border border-slate-200 bg-[#EFF4FF] px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600">Details</label>
              <textarea
                rows={4}
                required
                value={content}
                onChange={(e) => setContent(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-200 bg-[#EFF4FF] px-3 py-2 text-sm"
              />
            </div>
            <button
              type="submit"
              className="w-full rounded-lg bg-blue-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-800"
            >
              Publish Update
            </button>
          </form>
        </div>

        <div className="lg:col-span-2 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-3">
          <h2 className="text-base font-semibold text-slate-900">
            Published Updates ({updates.length})
          </h2>
          {updates.length === 0 ? (
            <p className="text-sm text-slate-500">No updates published yet.</p>
          ) : (
            updates.map((u) => (
              <div
                key={u._id}
                className="flex items-start justify-between gap-4 rounded-xl border border-slate-200 p-4"
              >
                <div>
                  <h3 className="font-semibold text-slate-900">{u.title}</h3>
                  <p className="mt-1 text-sm text-slate-600">{u.content}</p>
                  <small className="mt-1 block text-xs text-slate-400">
                    {new Date(u.publishedDate || u.createdAt || Date.now()).toLocaleString()}
                  </small>
                </div>
                <button
                  type="button"
                  onClick={() => handleDelete(u._id)}
                  className="inline-flex items-center gap-1 rounded-lg border border-red-200 bg-red-50 px-2.5 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-100"
                >
                  <Trash2 className="h-3.5 w-3.5" /> Delete
                </button>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
