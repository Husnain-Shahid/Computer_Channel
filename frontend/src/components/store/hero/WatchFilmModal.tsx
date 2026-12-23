'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  ArrowRight,
  Cpu,
  Layers,
  Pause,
  Play,
  ShieldCheck,
  Sparkles,
  X,
} from 'lucide-react';
import { getEffectivePrice, getPrimaryProductImage } from '@/lib/productUtils';
import type { Product } from '@/types';

interface WatchFilmModalProps {
  open: boolean;
  onClose: () => void;
  product: Product | null;
}

function WatchFilmContent({
  onClose,
  product,
}: {
  onClose: () => void;
  product: Product | null;
}) {
  const [chapter, setChapter] = useState(0);
  const [playing, setPlaying] = useState(true);

  const specPairs = Object.entries(product?.specs || {})
    .filter(([, v]) => v !== undefined && v !== null && String(v).trim() !== '')
    .slice(0, 6);

  const chapters = product
    ? [
        {
          index: '01',
          label: 'Industrial Architecture',
          title: product.name,
          subtitle: `${product.brand} · ${product.category}`,
          body:
            product.description && product.description.trim().length > 0
              ? product.description
              : `Engineered for sustained desktop and mobile workloads, stocked live at Computer Channel with verified specifications and formal invoice coverage.`,
        },
        {
          index: '02',
          label: 'Verified Silicon & Specs',
          title: 'Transparent Hardware Telemetry',
          subtitle:
            specPairs.length > 0
              ? `${specPairs.length} verified specification metrics on file`
              : 'Live catalog verified stock',
          body:
            specPairs.length > 0
              ? specPairs.map(([k, v]) => `${k}: ${String(v)}`).join('  ·  ')
              : 'Full hardware inspection and store-verified configurations available in store and online.',
        },
        {
          index: '03',
          label: 'Availability & Pricing',
          title: `Rs. ${getEffectivePrice(product).toLocaleString()}`,
          subtitle:
            (product.discount || 0) > 0
              ? `Includes ${product.discount}% direct markdown from Rs. ${(product.price ?? 0).toLocaleString()}`
              : 'Formal invoice & official warranty support',
          body: `${product.stock > 0 ? `${product.stock} unit(s) currently ready in stock for dispatch or pickup.` : 'Currently out of stock.'}`,
        },
      ]
    : [
        {
          index: '01',
          label: 'Digital Showroom',
          title: 'Computer Channel Online',
          subtitle: 'Smart Retail Technology · Live Inventory',
          body: 'An integrated technology platform syncing physical showroom hardware directly with instant online discovery, dynamic deals, and seamless ordering.',
        },
        {
          index: '02',
          label: '360° Product Inspection',
          title: 'Interactive WebGL Previews',
          subtitle: 'Inspect Architecture Before Ordering',
          body: 'Explore anodized aluminum builds, keyboard ergonomics, and internal component layers from any desktop, tablet, or smartphone.',
        },
        {
          index: '03',
          label: 'Verified Store Backing',
          title: 'Official Invoices & Warranty',
          subtitle: 'Trusted Fulfillment · Real Support',
          body: 'Every machine and peripheral carries transparent condition reporting, live warehouse stock status, and milestone order tracking.',
        },
      ];

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  useEffect(() => {
    if (!playing) return;
    const timer = setInterval(() => {
      setChapter((prev) => (prev + 1) % chapters.length);
    }, 4200);
    return () => clearInterval(timer);
  }, [playing, chapters.length]);

  const activeChapter = chapters[chapter];
  const imgUrl = product ? getPrimaryProductImage(product) : null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Product Showcase Film"
      onClick={onClose}
      className="fixed inset-0 z-[70] flex items-center justify-center bg-[#040c1b]/88 p-4 backdrop-blur-lg"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="animate-cc-fade-up relative w-full max-w-4xl overflow-hidden rounded-3xl border border-white/15 bg-[#06142e] text-white shadow-[0_32px_90px_rgba(0,0,0,0.65)]"
      >
        <div className="flex items-center justify-between border-b border-white/10 px-6 py-4">
          <div className="flex items-center gap-2.5">
            <span className="h-2 w-2 rounded-full bg-[#F45E0C]" />
            <span className="font-mono text-xs uppercase tracking-[0.2em] text-slate-300">
              Computer Channel // Studio Reel
            </span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setPlaying((p) => !p)}
              className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/5 px-3 py-1.5 text-xs font-medium text-slate-200 transition hover:bg-white/10"
            >
              {playing ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
              {playing ? 'Pause' : 'Play'}
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close product film"
              className="rounded-full border border-white/15 bg-white/5 p-2 text-slate-300 transition hover:bg-white/15 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="relative min-h-[380px] overflow-hidden bg-gradient-to-br from-[#041229] via-[#082454] to-[#0B1220] px-6 py-10 sm:px-10">
          <div className="pointer-events-none absolute -right-24 -top-24 h-80 w-80 rounded-full bg-[#1D4ED8]/30 blur-3xl" />
          <div className="pointer-events-none absolute -bottom-24 left-12 h-64 w-64 rounded-full bg-[#F45E0C]/20 blur-3xl" />

          <div className="relative z-10 grid items-center gap-8 md:grid-cols-[1.2fr_0.8fr]">
            <div key={activeChapter.index} className="animate-cc-fade-up space-y-4">
              <div className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/5 px-3 py-1 font-mono text-[11px] uppercase tracking-widest text-[#F45E0C]">
                <Sparkles className="h-3 w-3" />
                Chapter {activeChapter.index} · {activeChapter.label}
              </div>

              <h3 className="font-display text-3xl font-bold tracking-tight text-white sm:text-4xl">
                {activeChapter.title}
              </h3>

              <p className="font-mono text-xs uppercase tracking-wider text-blue-300">
                {activeChapter.subtitle}
              </p>

              <p className="max-w-xl text-sm leading-relaxed text-slate-300">
                {activeChapter.body}
              </p>

              {specPairs.length > 0 && (
                <div className="flex flex-wrap gap-2 pt-2">
                  {specPairs.slice(0, 4).map(([k, v]) => (
                    <span
                      key={k}
                      className="rounded-lg border border-white/10 bg-white/5 px-2.5 py-1 font-mono text-[11px] text-slate-200"
                    >
                      <span className="text-slate-400">{k}:</span> {String(v)}
                    </span>
                  ))}
                </div>
              )}
            </div>

            <div className="flex flex-col items-center justify-center rounded-2xl border border-white/10 bg-[#041229]/70 p-6 backdrop-blur-md">
              {imgUrl ? (
                <img
                  src={imgUrl}
                  alt={product?.name || 'Featured Product'}
                  className="h-48 w-full object-contain transition-transform duration-700 hover:scale-105"
                />
              ) : (
                <div className="flex h-48 w-full flex-col items-center justify-center gap-3 text-slate-400">
                  <div className="flex h-16 w-16 items-center justify-center rounded-2xl border border-white/15 bg-[#0B4392]/30 text-blue-300">
                    {chapter === 1 ? (
                      <Cpu className="h-8 w-8" />
                    ) : chapter === 2 ? (
                      <ShieldCheck className="h-8 w-8" />
                    ) : (
                      <Layers className="h-8 w-8" />
                    )}
                  </div>
                  <span className="font-mono text-xs uppercase tracking-widest text-slate-300">
                    {product?.brand || 'Computer Channel'} Hardware
                  </span>
                </div>
              )}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-4 border-t border-white/10 bg-[#040e22] px-6 py-4">
          <div className="flex flex-wrap items-center gap-2">
            {chapters.map((ch, idx) => (
              <button
                key={ch.index}
                type="button"
                onClick={() => {
                  setChapter(idx);
                  setPlaying(false);
                }}
                className={`rounded-full px-3.5 py-1.5 font-mono text-xs transition ${
                  chapter === idx
                    ? 'bg-[#F45E0C] font-semibold text-white'
                    : 'border border-white/10 bg-white/5 text-slate-300 hover:bg-white/10'
                }`}
              >
                {ch.index} · {ch.label}
              </button>
            ))}
          </div>

          <Link
            href={product ? `/products/${product._id}` : '/products'}
            onClick={onClose}
            className="inline-flex items-center gap-2 rounded-full bg-white px-5 py-2 text-xs font-bold text-[#0B1220] transition hover:bg-[#F45E0C] hover:text-white"
          >
            {product ? 'Configure & Buy' : 'Explore Store'}
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>
      </div>
    </div>
  );
}

export function WatchFilmModal({ open, onClose, product }: WatchFilmModalProps) {
  if (!open) return null;
  return <WatchFilmContent key={product?._id || 'default'} onClose={onClose} product={product} />;
}
