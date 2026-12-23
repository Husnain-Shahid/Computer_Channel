'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { ArrowRight, Tag } from 'lucide-react';
import { StoreNavbar } from '@/components/store/StoreNavbar';
import { StoreFooter } from '@/components/store/StoreFooter';
import { ProductCard } from '@/components/store/ProductCard';
import { apiClient } from '@/lib/apiClient';
import type { Offer, Product } from '@/types';

export default function OfferDetailPage() {
  const { slug } = useParams<{ slug: string }>();
  const [offer, setOffer] = useState<(Offer & { status?: string }) | null>(null);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);

  useEffect(() => {
    apiClient
      .get<{ offer: Offer & { status?: string } }>(`/offers/${encodeURIComponent(slug)}`)
      .then((res) => {
        setOffer(res.data.offer);
        setNotFound(false);
      })
      .catch(() => setNotFound(true))
      .finally(() => setLoading(false));
  }, [slug]);

  const themeColor = offer?.themeColor || '#0B4392';
  const products = (offer?.applicableProducts || []).filter(
    (p): p is Product => typeof p === 'object' && p !== null
  );

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900">
      <StoreNavbar />

      <main className="flex-1">
        {loading ? (
          <div className="mx-auto max-w-[1224px] px-4 py-10 sm:px-6 space-y-6">
            <div className="h-48 animate-pulse rounded-2xl bg-slate-200" />
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {[1, 2, 3, 4].map((n) => (
                <div key={n} className="h-64 animate-pulse rounded-2xl bg-slate-200" />
              ))}
            </div>
          </div>
        ) : notFound || !offer ? (
          <div className="mx-auto max-w-xl px-4 py-20 text-center">
            <h1 className="text-3xl font-extrabold text-slate-900">Offer Not Found</h1>
            <p className="mt-2 text-sm text-slate-500">
              This promotional offer has ended or does not exist.
            </p>
            <Link
              href="/offers"
              className="mt-6 inline-flex items-center gap-2 rounded-xl bg-[#0B4392] px-6 py-3 text-sm font-semibold text-white"
            >
              View Active Offers
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        ) : (
          <>
            <section
              className="relative overflow-hidden py-10 sm:py-14 text-white"
              style={{
                background: `linear-gradient(135deg, #041229 0%, ${themeColor} 100%)`,
              }}
            >
              {offer.bannerImage && (
                <img
                  src={offer.bannerImage}
                  alt={offer.title}
                  className="absolute inset-0 h-full w-full object-cover opacity-25"
                />
              )}
              <div className="relative z-10 mx-auto max-w-[1224px] px-4 sm:px-6 space-y-3">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3.5 py-1 text-xs font-extrabold uppercase tracking-wider backdrop-blur-md">
                  <Tag className="h-3.5 w-3.5 text-amber-300" />
                  {offer.discountPercentage}% OFF
                </span>
                <h1 className="text-3xl sm:text-4xl font-extrabold">{offer.title}</h1>
                {offer.description && (
                  <p className="max-w-2xl text-sm sm:text-base text-white/90">{offer.description}</p>
                )}
                <p className="text-xs text-white/80">
                  Valid: {new Date(offer.startDate).toLocaleDateString()} –{' '}
                  {new Date(offer.endDate).toLocaleDateString()}
                </p>
              </div>
            </section>

            <section className="mx-auto max-w-[1224px] px-4 py-8 sm:px-6">
              {products.length === 0 ? (
                <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center">
                  <p className="text-sm text-slate-600">
                    This offer applies store-wide to all active products!
                  </p>
                  <Link
                    href="/products"
                    className="mt-4 inline-flex items-center gap-2 rounded-xl bg-[#F45E0C] px-6 py-2.5 text-xs font-semibold text-white hover:bg-[#D94E04]"
                  >
                    Shop All Products
                    <ArrowRight className="h-4 w-4" />
                  </Link>
                </div>
              ) : (
                <div className="grid grid-cols-2 gap-2.5 min-[380px]:gap-3 sm:gap-4 lg:grid-cols-4">
                  {products.map((p) => (
                    <ProductCard
                      key={p._id}
                      product={{
                        ...p,
                        discount: Math.max(p.discount || 0, offer.discountPercentage),
                      }}
                    />
                  ))}
                </div>
              )}
            </section>
          </>
        )}
      </main>

      <StoreFooter />
    </div>
  );
}
