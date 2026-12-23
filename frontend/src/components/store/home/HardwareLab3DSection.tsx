'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { useLightweightMode } from '@/hooks/useLightweightMode';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { ArrowRight, Box, Layers, Mouse, RotateCw } from 'lucide-react';
import {
  resolveCategory3DMode,
  type Supported3DMode,
} from '@/components/store/webgl/modelOptions';
import { getEffectivePrice, getSupportedCategories } from '@/lib/productUtils';
import type { Category, Product } from '@/types';

const Interactive3DShowcaseCanvas = dynamic(
  () =>
    import('@/components/store/webgl/Interactive3DModels').then(
      (m) => m.Interactive3DShowcaseCanvas
    ),
  { ssr: false }
);

interface HardwareLab3DSectionProps {
  categories: Category[];
  products: Product[];
}

export function HardwareLab3DSection({ categories, products }: HardwareLab3DSectionProps) {
  const supportedModules = useMemo(() => {
    const supportedCats = getSupportedCategories(categories, products);
    const seenModes = new Set<Supported3DMode>();
    const items: Array<{
      cat: (typeof supportedCats)[number];
      mode: Supported3DMode;
      matchedProducts: Product[];
    }> = [];

    for (const cat of supportedCats) {
      const mode = resolveCategory3DMode(cat.name);
      if (!mode || seenModes.has(mode)) continue;
      seenModes.add(mode);
      const matchedProducts = products.filter(
        (p) => p.category.toLowerCase() === cat.name.toLowerCase()
      );
      items.push({ cat, mode, matchedProducts });
    }
    return items;
  }, [categories, products]);

  const [selectedSlug, setSelectedSlug] = useState<string>('');
  const [explodeAmount, setExplodeAmount] = useState<number>(0.45);
  const [dpiBoost, setDpiBoost] = useState<boolean>(false);
  const [pressedKeys, setPressedKeys] = useState<Set<number>>(() => new Set());

  const viewport = useRef<HTMLDivElement>(null);
  const [mounted, setMounted] = useState(false);
  const lightweight = useLightweightMode();
  const hasModels = !lightweight && supportedModules.length > 0;
  useEffect(() => {
    if (!hasModels || mounted || !viewport.current) return;
    if (typeof IntersectionObserver === 'undefined') {
      queueMicrotask(() => setMounted(true));
      return;
    }
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) setMounted(true);
    }, { rootMargin: '450px 0px' });
    observer.observe(viewport.current);
    return () => observer.disconnect();
  }, [hasModels, mounted]);

  if (!hasModels) return null;

  const activeModule =
    supportedModules.find((m) => m.cat.slug === selectedSlug) || supportedModules[0];
  const { cat, mode, matchedProducts } = activeModule;

  const handleKeyPress = (idx: number) => {
    setPressedKeys((prev) => {
      const next = new Set(prev);
      next.add(idx);
      return next;
    });
    setTimeout(() => {
      setPressedKeys((prev) => {
        const next = new Set(prev);
        next.delete(idx);
        return next;
      });
    }, 240);
  };

  const modeDescription =
    mode === 'pc'
      ? 'Drag the exploded-view slider to inspect tempered glass, GPU, CPU cooler, and DDR5 memory layers.'
      : mode === 'laptop'
        ? 'Rotate 360° or separate internal vapor-chamber cooling, logic board, keyboard deck, and display panel.'
        : mode === 'gaming'
          ? 'Spin 360° to inspect sculpted ergonomics and toggle performance DPI glow.'
          : mode === 'keyboard'
            ? 'Click individual 3D keycaps to test tactile mechanical travel and switch underglow.'
            : 'Drag to rotate 360° and inspect acoustic cup materials.';

  return (
    <section className="mx-auto max-w-[1320px] px-3 py-8 min-[380px]:px-4 sm:px-8 sm:py-12">
      <div className="overflow-hidden rounded-2xl border border-slate-200/80 bg-[#041229] text-white shadow-2xl sm:rounded-3xl">
        <div className="grid min-w-0 lg:grid-cols-[1.15fr_0.85fr]">
          {/* Interactive 3D Viewport */}
          <div className="relative h-[250px] min-w-0 overflow-hidden border-b border-white/10 bg-gradient-to-br from-[#041229] via-[#07204a] to-[#0B1220] sm:h-[360px] lg:h-[440px] lg:border-r lg:border-b-0">
            <div ref={viewport} className="relative z-10 h-full w-full">
              {mounted && <Interactive3DShowcaseCanvas
                mode={mode}
                explode={explodeAmount}
                dpiBoost={dpiBoost}
                pressedKeys={pressedKeys}
                onPressKey={handleKeyPress}
              />}
            </div>

            {/* Bottom Controls Overlay */}
            <div className="pointer-events-none absolute inset-x-3 bottom-3 z-20 flex flex-wrap items-center justify-between gap-2 sm:inset-x-4 sm:bottom-4 sm:gap-3">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-[#041229]/80 px-2.5 py-1 font-mono text-[9px] uppercase tracking-wider text-slate-300 backdrop-blur-md sm:px-3 sm:text-[10px]">
                <RotateCw className="h-3 w-3 text-[#F45E0C]" />
                360° Drag Orbit
              </span>

              {(mode === 'pc' || mode === 'laptop') && (
                <div className="pointer-events-auto flex items-center gap-2 rounded-full border border-white/15 bg-[#041229]/85 px-3 py-1 backdrop-blur-md sm:gap-3 sm:px-4 sm:py-1.5">
                  <span className="font-mono text-[9px] uppercase tracking-wider text-slate-300 sm:text-[10px]">
                    Exploded
                  </span>
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.01}
                    value={explodeAmount}
                    onChange={(e) => setExplodeAmount(Number(e.target.value))}
                    aria-label="Exploded view amount"
                    className="w-16 accent-[#F45E0C] sm:w-24"
                  />
                  <span className="font-mono text-[9px] font-bold text-[#F45E0C] sm:text-[10px]">
                    {Math.round(explodeAmount * 100)}%
                  </span>
                </div>
              )}

              {mode === 'gaming' && (
                <button
                  type="button"
                  onClick={() => setDpiBoost((b) => !b)}
                  className={`pointer-events-auto inline-flex items-center gap-1.5 rounded-full border px-3 py-1 font-mono text-[9px] font-bold uppercase tracking-wider transition sm:px-3.5 sm:py-1.5 sm:text-[10px] ${
                    dpiBoost
                      ? 'border-[#F45E0C] bg-[#F45E0C] text-white'
                      : 'border-white/20 bg-[#041229]/80 text-slate-200 hover:border-[#F45E0C]'
                  }`}
                >
                  <Mouse className="h-3 w-3" />
                  {dpiBoost ? 'Turbo DPI Active' : 'Toggle DPI Mode'}
                </button>
              )}
            </div>
          </div>

          {/* Right Category Controls & Live Stock Links */}
          <div className="flex min-w-0 flex-col justify-between overflow-hidden p-4 sm:p-6 lg:p-8">
            <div className="min-w-0 space-y-4 sm:space-y-5">
              <div>
                <div className="inline-flex items-center gap-2 font-mono text-[10px] font-semibold uppercase tracking-[0.2em] text-[#F45E0C] sm:text-[11px] sm:tracking-[0.22em]">
                  <Box className="h-3.5 w-3.5" />
                  Interactive 3D Lab
                </div>
                <h2 className="mt-1.5 font-display text-xl font-bold tracking-tight text-white sm:mt-2 sm:text-2xl lg:text-3xl">
                  Inspect Architecture in 360°
                </h2>
                <p className="mt-1.5 text-xs leading-relaxed text-slate-300">
                  {modeDescription}
                </p>
              </div>

              {/* Tabs strictly for supported categories */}
              <div className="flex flex-wrap gap-1.5 sm:gap-2">
                {supportedModules.map((mod) => {
                  const active = mod.cat.slug === cat.slug;
                  return (
                    <button
                      key={mod.cat._id}
                      type="button"
                      onClick={() => setSelectedSlug(mod.cat.slug)}
                      className={`inline-flex max-w-full items-center gap-1.5 rounded-full px-3 py-1.5 text-[11px] font-semibold transition sm:px-3.5 sm:text-xs ${
                        active
                          ? 'bg-[#F45E0C] text-white shadow-sm'
                          : 'border border-white/15 bg-white/5 text-slate-300 hover:bg-white/10 hover:text-white'
                      }`}
                    >
                      <Layers className="h-3 w-3 shrink-0" />
                      <span className="truncate">{mod.cat.name}</span>
                    </button>
                  );
                })}
              </div>

              {/* Real Products in Selected Supported Category */}
              <div className="min-w-0 space-y-2 border-t border-white/10 pt-3.5 sm:pt-4">
                <div className="truncate font-mono text-[10px] uppercase tracking-widest text-slate-400">
                  Live Stock in {cat.name} ({matchedProducts.length})
                </div>
                {matchedProducts.length === 0 ? (
                  <div className="rounded-xl border border-white/10 bg-white/[0.03] px-3.5 py-2.5 text-xs text-slate-400 sm:px-4 sm:py-3">
                    Category configured in store — check catalog for upcoming stock additions.
                  </div>
                ) : (
                  <div className="space-y-2">
                    {matchedProducts.slice(0, 3).map((p) => (
                      <Link
                        key={p._id}
                        href={`/products/${p._id}`}
                        className="flex min-w-0 items-center justify-between gap-2 rounded-xl border border-white/10 bg-white/[0.04] px-3 py-2 transition hover:border-[#F45E0C]/60 hover:bg-white/[0.08] sm:gap-3 sm:px-3.5 sm:py-2.5"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="truncate text-xs font-bold text-white">{p.name}</div>
                          <div className="truncate font-mono text-[10px] text-slate-400">
                            {p.brand} · {p.stock > 0 ? `${p.stock} in stock` : 'Out of stock'}
                          </div>
                        </div>
                        <span className="shrink-0 font-mono text-[11px] font-bold text-[#F45E0C] sm:text-xs">
                          Rs. {getEffectivePrice(p).toLocaleString()}
                        </span>
                      </Link>
                    ))}
                  </div>
                )}
              </div>
            </div>

            <div className="mt-5 border-t border-white/10 pt-4 sm:mt-6">
              <Link
                href={`/products?category=${encodeURIComponent(cat.name)}`}
                className="inline-flex items-center gap-2 rounded-full bg-white px-5 py-2.5 text-xs font-bold text-[#0B1220] transition hover:bg-[#F45E0C] hover:text-white"
              >
                Shop All {cat.name}
                <ArrowRight className="h-4 w-4" />
              </Link>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
