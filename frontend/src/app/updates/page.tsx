'use client';

import { useEffect, useState } from 'react';
import { Megaphone } from 'lucide-react';
import { StoreNavbar } from '@/components/store/StoreNavbar';
import { StoreFooter } from '@/components/store/StoreFooter';
import { apiClient, formatApiError } from '@/lib/apiClient';
import type { DailyUpdate } from '@/types';

export default function DailyUpdatesPage() {
  const [updates, setUpdates] = useState<DailyUpdate[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    apiClient
      .get<{ updates: DailyUpdate[] }>('/daily-updates')
      .then((res) => setUpdates(res.data.updates || []))
      .catch((err) => setError(formatApiError(err, 'Failed to load daily updates')))
      .finally(() => setLoading(false));
  }, []);

  return (
    <div className="min-h-screen flex flex-col bg-white text-slate-900">
      <StoreNavbar />

      <section className="relative overflow-hidden bg-[#041229] py-12 text-white">
        <div className="relative z-10 mx-auto max-w-[1320px] px-4 sm:px-8">
          <div className="inline-flex items-center gap-2 font-mono text-[11px] font-semibold uppercase tracking-[0.22em] text-[#F45E0C]">
            <Megaphone className="h-3.5 w-3.5" />
            Store Dispatches
          </div>
          <h1 className="mt-2 font-display text-3xl font-bold tracking-tight sm:text-4xl">
            Daily Store Updates
          </h1>
          <p className="mt-1.5 max-w-xl text-sm text-slate-300">
            New stock arrivals, hardware announcements, and store notices from Computer Channel.
          </p>
        </div>
      </section>

      <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-10 sm:px-8">
        {error && (
          <div className="mb-6 rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
            {error}
          </div>
        )}

        {loading ? (
          <div className="space-y-4">
            {[1, 2, 3].map((n) => (
              <div key={n} className="h-28 animate-pulse rounded-3xl bg-slate-100" />
            ))}
          </div>
        ) : updates.length === 0 ? (
          <div className="rounded-3xl border border-dashed border-slate-200 p-12 text-center text-sm text-slate-500">
            No daily updates published yet.
          </div>
        ) : (
          <div className="space-y-4">
            {updates.map((u, idx) => (
              <article
                key={u._id}
                className="rounded-3xl border border-slate-200/90 bg-white p-6 shadow-xs transition hover:border-blue-200 hover:shadow-md"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-orange-50 text-[#F45E0C]">
                      <Megaphone className="h-4 w-4" />
                    </span>
                    <h2 className="font-display text-lg font-bold text-[#0B1220]">
                      {u.title}
                    </h2>
                    {idx === 0 && (
                      <span className="rounded-full bg-[#0B4392] px-2.5 py-0.5 font-mono text-[10px] font-bold uppercase text-white">
                        Latest
                      </span>
                    )}
                  </div>
                  <span className="font-mono text-xs text-slate-400">
                    {new Date(u.publishedDate || u.createdAt || '').toLocaleDateString()}
                  </span>
                </div>
                <p className="mt-3 whitespace-pre-line text-sm leading-relaxed text-slate-600">
                  {u.content}
                </p>
              </article>
            ))}
          </div>
        )}
      </main>

      <StoreFooter />
    </div>
  );
}
