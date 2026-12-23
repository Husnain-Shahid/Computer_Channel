'use client';

import Link from 'next/link';
import {
  ArrowRight,
  Award,
  BatteryCharging,
  CheckCircle2,
  Laptop,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import {
  extractVerifiedUsedDetails,
  getEffectivePrice,
  isUsedLaptopProduct,
} from '@/lib/productUtils';
import { ProductCard } from '@/components/store/ProductCard';
import type { Product } from '@/types';

interface UsedLaptopsSectionProps {
  products: Product[];
  wishlistSet: Set<string>;
}

const INSPECTION_PILLARS = [
  {
    icon: Award,
    label: 'Condition Grading',
    note: 'Grade documented only when physically inspected and attached to listing specs.',
  },
  {
    icon: BatteryCharging,
    label: 'Battery Health',
    note: 'Measured battery wear & cycle health displayed strictly from verified test results.',
  },
  {
    icon: ShieldCheck,
    label: 'Warranty Coverage',
    note: 'Checking warranty terms shown directly from verified product records.',
  },
  {
    icon: Sparkles,
    label: 'Cosmetic Inspection',
    note: 'Chassis & display cosmetic condition verified per individual unit.',
  },
];

export function UsedLaptopsSection({ products, wishlistSet }: UsedLaptopsSectionProps) {
  const usedLaptops = products.filter((p) => isUsedLaptopProduct(p));

  return (
    <section className="relative overflow-hidden bg-[#041229] py-10 text-white sm:py-16 lg:py-24">
      <div className="pointer-events-none absolute -left-24 top-12 h-80 w-80 rounded-full bg-[#0B4392]/35 blur-3xl" />
      <div className="pointer-events-none absolute -right-24 bottom-0 h-80 w-80 rounded-full bg-[#F45E0C]/15 blur-3xl" />

      <div className="relative z-10 mx-auto max-w-[1320px] px-3 min-[380px]:px-4 sm:px-8">
        {/* Section Header */}
        <div className="mb-6 flex flex-wrap items-end justify-between gap-4 border-b border-white/10 pb-4 sm:mb-10 sm:gap-6 sm:pb-6">
          <div className="space-y-2 sm:space-y-2.5">
            <div className="inline-flex items-center gap-2 rounded-full border border-[#F45E0C]/40 bg-[#F45E0C]/10 px-3 py-1 font-mono text-[10px] font-semibold uppercase tracking-[0.18em] text-[#F45E0C] sm:px-3.5 sm:text-[11px] sm:tracking-[0.2em]">
              <CheckCircle2 className="h-3.5 w-3.5" />
              Verified Pre-Owned Hardware
            </div>
            <h2 className="font-display text-2xl font-bold tracking-tight text-white sm:text-3xl lg:text-4xl">
              Certified Used Laptops
            </h2>
            <p className="max-w-2xl text-xs leading-relaxed text-slate-300 sm:text-sm">
              Dedicated pre-owned inventory displaying only verified condition grading, battery diagnostics, warranty terms, and transparent original vs. discounted pricing from live product records.
            </p>
          </div>

          <Link
            href="/products?category=Laptop"
            className="inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/5 px-4 py-2 text-xs font-bold text-white backdrop-blur-xs transition hover:border-[#F45E0C] hover:bg-[#F45E0C] sm:px-5 sm:py-2.5"
          >
            Browse All Laptops
            <ArrowRight className="h-4 w-4" />
          </Link>
        </div>

        {usedLaptops.length > 0 ? (
          <div className="space-y-8">
            <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3 lg:gap-6">
              {usedLaptops.slice(0, 6).map((laptop) => {
                const used = extractVerifiedUsedDetails(laptop);
                const effectivePrice = getEffectivePrice(laptop);
                const hasDiscount = (laptop.discount || 0) > 0;

                const verifiedMetrics = [
                  used.conditionGrade
                    ? { label: 'Condition Grade', value: used.conditionGrade }
                    : null,
                  used.batteryHealth
                    ? { label: 'Battery Health', value: used.batteryHealth }
                    : null,
                  used.warranty ? { label: 'Warranty', value: used.warranty } : null,
                  used.cosmeticCondition
                    ? { label: 'Cosmetic', value: used.cosmeticCondition }
                    : null,
                ].filter((m): m is { label: string; value: string } => m !== null);

                return (
                  <div
                    key={laptop._id}
                    className="flex min-w-0 flex-col justify-between gap-3 rounded-2xl border border-white/15 bg-white/[0.04] p-3 backdrop-blur-md sm:gap-4 sm:rounded-3xl sm:p-4"
                  >
                    {/* Verified Pre-Owned Telemetry Strip (only shown for fields present in product data) */}
                    {verifiedMetrics.length > 0 && (
                      <div className="grid grid-cols-2 gap-2">
                        {verifiedMetrics.map((m) => (
                          <div
                            key={m.label}
                            className="rounded-xl border border-white/10 bg-[#09152E] px-3 py-2"
                          >
                            <div className="font-mono text-[9px] uppercase tracking-wider text-slate-400">
                              {m.label}
                            </div>
                            <div className="mt-0.5 truncate text-xs font-bold text-white">
                              {m.value}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}

                    {/* Original & Discounted Price Header when present */}
                    <div className="flex items-center justify-between rounded-xl border border-white/10 bg-white/[0.03] px-3.5 py-2">
                      <div>
                        <span className="font-mono text-[10px] uppercase tracking-wider text-slate-400">
                          {hasDiscount ? 'Discounted Price' : 'Verified Price'}
                        </span>
                        <div className="font-display text-lg font-bold text-white">
                          Rs. {effectivePrice.toLocaleString()}
                        </div>
                      </div>
                      {hasDiscount && (
                        <div className="text-right">
                          <span className="font-mono text-[10px] text-slate-400 line-through">
                            Rs. {(laptop.price ?? 0).toLocaleString()}
                          </span>
                          <div className="font-mono text-xs font-bold text-[#F45E0C]">
                            -{laptop.discount}% OFF
                          </div>
                        </div>
                      )}
                    </div>

                    <ProductCard
                      product={laptop}
                      glassy
                      initialWishlisted={wishlistSet.has(laptop.name)}
                    />
                  </div>
                );
              })}
            </div>
          </div>
        ) : (
          /* Honest Empty State when no verified used laptops exist in live DB */
          <div className="grid gap-5 rounded-2xl border border-white/15 bg-white/[0.03] p-4 sm:gap-8 sm:rounded-3xl sm:p-8 lg:grid-cols-[1.15fr_0.85fr] lg:items-center lg:p-10">
            <div className="space-y-4 sm:space-y-5">
              <div className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/5 px-3 py-1 font-mono text-[10px] text-blue-200 sm:text-[11px]">
                <Laptop className="h-3.5 w-3.5 text-[#F45E0C]" />
                0 Pre-Owned Listings Currently Active
              </div>

              <h3 className="font-display text-xl font-bold tracking-tight text-white sm:text-2xl lg:text-3xl">
                Every Used Laptop Is Listed Only After Full Inspection
              </h3>

              <p className="max-w-xl text-xs leading-relaxed text-slate-300 sm:text-sm">
                No pre-owned units are currently published in live store inventory. To guarantee accuracy, Computer Channel only displays verified condition grades, battery health metrics, cosmetic notes, and warranty coverage directly attached to inspected stock.
              </p>

              <div className="flex flex-wrap gap-2.5 pt-1 sm:gap-3">
                <Link
                  href="/products?category=Laptop"
                  className="inline-flex items-center gap-2 rounded-full bg-[#F45E0C] px-5 py-2 text-xs font-bold text-white transition hover:bg-[#D94E04] sm:px-6 sm:py-2.5"
                >
                  Explore Current Laptops
                  <ArrowRight className="h-4 w-4" />
                </Link>
                <Link
                  href="/updates"
                  className="inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/5 px-4 py-2 text-xs font-semibold text-white transition hover:bg-white/10 sm:px-5 sm:py-2.5"
                >
                  Check Daily Stock Arrivals
                </Link>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2.5 sm:gap-3">
              {INSPECTION_PILLARS.map((pillar) => {
                const Icon = pillar.icon;
                return (
                  <div
                    key={pillar.label}
                    className="min-w-0 rounded-xl border border-white/10 bg-[#09152E]/90 p-3 sm:rounded-2xl sm:p-4"
                  >
                    <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#0B4392]/40 text-blue-300 sm:h-9 sm:w-9 sm:rounded-xl">
                      <Icon className="h-4 w-4 text-[#F45E0C]" />
                    </div>
                    <h4 className="mt-2.5 font-display text-xs font-bold text-white sm:mt-3 sm:text-sm">
                      {pillar.label}
                    </h4>
                    <p className="mt-1 text-[11px] leading-snug text-slate-400 sm:text-xs sm:leading-relaxed">
                      {pillar.note}
                    </p>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
