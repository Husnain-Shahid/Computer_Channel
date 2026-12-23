'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { ArrowRight, Flame, Tag } from 'lucide-react';
import { StoreNavbar } from '@/components/store/StoreNavbar';
import { StoreFooter } from '@/components/store/StoreFooter';
import { apiClient, formatApiError } from '@/lib/apiClient';
import type { Offer } from '@/types';

export default function OffersPage() {
  const [offers, setOffers] = useState<Offer[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    apiClient
      .get<{ offers: Offer[] }>('/offers/active')
      .then((res) => setOffers(res.data.offers || []))
      .catch((err) => setError(formatApiError(err, 'Failed to load active offers')))
      .finally(() => setLoading(false));
  }, []);

  return (
    <div className="min-h-screen flex flex-col bg-white text-slate-900">
      <StoreNavbar />

      <section className="relative overflow-hidden bg-[#041229] py-12 text-white">
        <div className="relative z-10 mx-auto max-w-[1320px] px-4 sm:px-8">
          <div className="inline-flex items-center gap-2 font-mono text-[11px] font-semibold uppercase tracking-[0.22em] text-[#F45E0C]">
            <Flame className="h-3.5 w-3.5" />
            Verified Promotions
          </div>
          <h1 className="mt-2 font-display text-3xl font-bold tracking-tight sm:text-4xl">
            Active Offers &amp; Markdowns
          </h1>
          <p className="mt-1.5 max-w-xl text-sm text-slate-300">
            Valid store-wide and product-specific hardware discounts live right now at Computer Channel.
          </p>
        </div>
      </section>

      <main className="mx-auto w-full max-w-[1320px] flex-1 px-4 py-10 sm:px-8">
        {error && (
          <div className="mb-6 rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
            {error}
          </div>
        )}

        {loading ? (
          <div className="grid gap-5 md:grid-cols-2">
            {[1, 2].map((n) => (
              <div key={n} className="h-44 animate-pulse rounded-3xl bg-slate-100" />
            ))}
          </div>
        ) : offers.length === 0 ? (
          <div className="rounded-3xl border border-dashed border-slate-200 bg-slate-50/70 p-12 text-center text-sm text-slate-500">
            No active offers right now. Check back soon or browse our{' '}
            <Link href="/products" className="font-semibold text-[#0B4392] hover:underline">
              hardware catalogue
            </Link>
            .
          </div>
        ) : (
          <div className="grid gap-6 md:grid-cols-2">
            {offers.map((offer) => (
              <div
                key={offer._id}
                className="flex flex-col justify-between rounded-3xl border border-slate-200 bg-gradient-to-br from-white to-blue-50/40 p-7 shadow-xs transition hover:border-[#0B4392]/40 hover:shadow-lg"
              >
                <div>
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-[#F45E0C] px-3.5 py-1 font-mono text-xs font-bold text-white">
                    <Tag className="h-3.5 w-3.5" /> {offer.discountPercentage}% OFF
                  </span>
                  <h2 className="mt-4 font-display text-2xl font-bold text-[#0B1220]">
                    {offer.title}
                  </h2>
                  {offer.description && (
                    <p className="mt-2 text-sm leading-relaxed text-slate-600">
                      {offer.description}
                    </p>
                  )}
                </div>
                <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-slate-200/70 pt-4 text-xs text-slate-500">
                  <span className="font-mono">
                    Valid: {new Date(offer.startDate).toLocaleDateString()} –{' '}
                    {new Date(offer.endDate).toLocaleDateString()}
                  </span>
                  <Link
                    href={offer.slug ? `/offers/${offer.slug}` : '/products'}
                    className="inline-flex items-center gap-1 font-bold text-[#0B4392] hover:text-[#F45E0C]"
                  >
                    Shop Offer <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                </div>
              </div>
            ))}
          </div>
        )}
      </main>

      <StoreFooter />
    </div>
  );
}
