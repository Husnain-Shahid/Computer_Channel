'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  ArrowUp,
  ArrowUpRight,
  Clock,
  Cpu,
  Headphones,
  MapPin,
  Phone,
  ShieldCheck,
  Truck,
} from 'lucide-react';
import { apiClient } from '@/lib/apiClient';
import { getCached, isCacheFresh, setCached } from '@/lib/quickCache';
import type { StoreInfo } from '@/types';

export function StoreFooter() {
  const [storeInfo, setStoreInfo] = useState<StoreInfo | null>(null);

  useEffect(() => {
    let active = true;
    const cachedInfo = getCached<StoreInfo>('store:info');
    if (cachedInfo) {
      Promise.resolve().then(() => {
        if (active) setStoreInfo(cachedInfo);
      });
    }
    if (isCacheFresh('store:info', 300_000)) {
      return () => {
        active = false;
      };
    }
    apiClient
      .get<{ storeInfo: StoreInfo }>('/store-info')
      .then((res) => {
        setCached('store:info', res.data.storeInfo);
        if (active) setStoreInfo(res.data.storeInfo);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  return (
    <footer className="mt-auto print:hidden">
      {/* Architectural Trust Strip */}
      <section className="border-t border-slate-200/80 bg-slate-50/90 py-6 sm:py-8">
        <div className="mx-auto grid max-w-[1320px] grid-cols-1 gap-4 px-3 min-[360px]:grid-cols-2 min-[380px]:px-4 sm:gap-6 sm:px-8 lg:grid-cols-4">
          <div className="flex items-start gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-white text-[#0B4392] shadow-2xs sm:h-10 sm:w-10">
              <Cpu className="h-4 w-4 sm:h-5 sm:w-5" />
            </div>
            <div className="min-w-0">
              <div className="text-xs font-bold text-[#0B1220]">Genuine Hardware</div>
              <div className="mt-0.5 text-[11px] leading-relaxed text-slate-500">
                Verified laptops, desktops &amp; PC components
              </div>
            </div>
          </div>

          <div className="flex items-start gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-white text-[#0B4392] shadow-2xs sm:h-10 sm:w-10">
              <ShieldCheck className="h-4 w-4 sm:h-5 sm:w-5" />
            </div>
            <div className="min-w-0">
              <div className="text-xs font-bold text-[#0B1220]">Official Warranty</div>
              <div className="mt-0.5 text-[11px] leading-relaxed text-slate-500">
                Formal digital invoice on every order
              </div>
            </div>
          </div>

          <div className="flex items-start gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-white text-[#0B4392] shadow-2xs sm:h-10 sm:w-10">
              <Truck className="h-4 w-4 sm:h-5 sm:w-5" />
            </div>
            <div className="min-w-0">
              <div className="text-xs font-bold text-[#0B1220]">Tracked Fulfillment</div>
              <div className="mt-0.5 text-[11px] leading-relaxed text-slate-500">
                Live order milestones through delivery
              </div>
            </div>
          </div>

          <div className="flex items-start gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-white text-[#F45E0C] shadow-2xs sm:h-10 sm:w-10">
              <Headphones className="h-4 w-4 sm:h-5 sm:w-5" />
            </div>
            <div className="min-w-0">
              <div className="text-xs font-bold text-[#0B1220]">Direct Store Support</div>
              <div className="mt-0.5 text-[11px] leading-relaxed text-slate-500">
                In-store inspection &amp; phone consultation
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Deep Navy Architectural Footer */}
      <div className="relative overflow-hidden bg-[#041229] text-slate-300">
        <div className="relative z-10 mx-auto max-w-[1320px] px-4 py-10 sm:px-8 sm:py-14">
          <div className="grid grid-cols-2 gap-7 sm:gap-8 md:grid-cols-2 lg:grid-cols-[1.4fr_1fr_1fr_1.2fr] lg:gap-10">
            {/* Brand Identity Column */}
            <div className="col-span-2 space-y-4 md:col-span-1">
              <Link href="/" className="inline-flex items-center gap-2.5">
                <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-[#0B4392] to-[#1D4ED8] text-white shadow-sm">
                  <Cpu className="h-5 w-5" />
                </span>
                <span className="font-display text-lg font-bold tracking-tight text-white">
                  Computer Channel
                </span>
              </Link>
              <p className="max-w-xs text-xs leading-relaxed text-slate-400">
                &ldquo;Join the <span className="font-semibold text-[#F45E0C]">digital revolution</span>&rdquo; —
                curated laptops, workstations, gaming hardware, and live inventory built for enthusiasts and professionals.
              </p>
              <div className="pt-1">
                <Link
                  href="/location"
                  className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/5 px-4 py-2 text-xs font-semibold text-white transition hover:border-[#F45E0C] hover:bg-[#F45E0C]"
                >
                  <MapPin className="h-3.5 w-3.5" />
                  Visit Physical Store
                  <ArrowUpRight className="h-3.5 w-3.5" />
                </Link>
              </div>
            </div>

            {/* Storefront Navigation */}
            <div>
              <h3 className="font-mono text-[11px] font-semibold uppercase tracking-[0.2em] text-slate-400">
                Explore
              </h3>
              <ul className="mt-4 space-y-2.5 text-xs">
                <li>
                  <Link href="/" className="text-slate-300 transition hover:text-white">
                    Home Showcase
                  </Link>
                </li>
                <li>
                  <Link href="/products" className="text-slate-300 transition hover:text-white">
                    All Hardware &amp; Laptops
                  </Link>
                </li>
                <li>
                  <Link href="/offers" className="text-slate-300 transition hover:text-white">
                    Active Offers &amp; Sales
                  </Link>
                </li>
                <li>
                  <Link href="/updates" className="text-slate-300 transition hover:text-white">
                    Daily Store Updates
                  </Link>
                </li>
              </ul>
            </div>

            {/* Customer Support & Account */}
            <div>
              <h3 className="font-mono text-[11px] font-semibold uppercase tracking-[0.2em] text-slate-400">
                Customer Support
              </h3>
              <ul className="mt-4 space-y-2.5 text-xs">
                <li>
                  <Link href="/dashboard" className="text-slate-300 transition hover:text-white">
                    Customer Dashboard
                  </Link>
                </li>
                <li>
                  <Link href="/orders" className="text-slate-300 transition hover:text-white">
                    Order Tracking &amp; Invoices
                  </Link>
                </li>
                <li>
                  <Link href="/cart" className="text-slate-300 transition hover:text-white">
                    Shopping Cart
                  </Link>
                </li>
                <li>
                  <Link
                    href="/profile?tab=wishlist"
                    className="text-slate-300 transition hover:text-white"
                  >
                    Saved Wishlist
                  </Link>
                </li>
              </ul>
            </div>

            {/* Contact & Store Hours */}
            <div className="col-span-2 flex flex-col justify-between space-y-5 md:col-span-1">
              <div>
                <h3 className="font-mono text-[11px] font-semibold uppercase tracking-[0.2em] text-slate-400">
                  Contact &amp; Hours
                </h3>
                <ul className="mt-4 space-y-3 text-xs">
                  <li className="flex items-start gap-2.5">
                    <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#F45E0C]" />
                    <span className="leading-relaxed text-slate-300">
                      {storeInfo?.address || 'Shop #14, Hafeez Center, Lahore, Pakistan'}
                    </span>
                  </li>
                  <li className="flex items-center gap-2.5">
                    <Phone className="h-3.5 w-3.5 shrink-0 text-[#F45E0C]" />
                    <span className="font-mono text-slate-200">
                      {storeInfo?.phone || '+92-42-35761234'}
                    </span>
                  </li>
                  <li className="flex items-center gap-2.5">
                    <Clock className="h-3.5 w-3.5 shrink-0 text-[#F45E0C]" />
                    <span className="text-slate-300">
                      {storeInfo?.openingHours || 'Mon - Sat: 11:00 AM - 9:00 PM'}
                    </span>
                  </li>
                </ul>
              </div>

              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
                  aria-label="Scroll to top"
                  className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/5 px-3.5 py-1.5 font-mono text-[11px] text-slate-300 transition hover:border-[#F45E0C] hover:bg-[#F45E0C] hover:text-white"
                >
                  <span>Back to top</span>
                  <ArrowUp className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          </div>

          <div className="mt-12 flex flex-wrap items-center justify-between gap-4 border-t border-white/10 pt-6 text-[11px] text-slate-400">
            <span>
              © {new Date().getFullYear()} {storeInfo?.storeName || 'Computer Channel'}. All rights reserved.
            </span>
            <div className="flex items-center gap-5 font-mono uppercase tracking-wider">
              <Link href="/products" className="transition hover:text-white">
                Catalog
              </Link>
              <Link href="/offers" className="transition hover:text-white">
                Deals
              </Link>
              <Link href="/location" className="transition hover:text-white">
                Location
              </Link>
            </div>
          </div>
        </div>
      </div>
    </footer>
  );
}
