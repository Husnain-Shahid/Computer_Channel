'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { ArrowUpRight, ChevronRight, Layers } from 'lucide-react';
import { DEFAULT_CATEGORY_FALLBACK, resolveCategoryImage } from '@/lib/categoryImages';
import { getCategoryDescriptor, getSupportedCategories } from '@/lib/productUtils';
import type { Category, Product } from '@/types';

gsap.registerPlugin(ScrollTrigger);

interface CategoryShowcaseGridProps {
  categories: Category[];
  products: Product[];
}

function InteractiveCategoryTile({
  cat,
  index,
}: {
  cat: ReturnType<typeof getSupportedCategories>[number];
  index: number;
}) {
  const tileRef = useRef<HTMLAnchorElement | null>(null);
  const [failedUrl, setFailedUrl] = useState<string | null>(null);

  const candidateImg = resolveCategoryImage(cat.name, cat.imageUrl || cat.sampleImage);
  const imgSrc = failedUrl === candidateImg ? DEFAULT_CATEGORY_FALLBACK : candidateImg;

  const descriptor = getCategoryDescriptor(cat.name);

  const handleMouseMove = (e: React.MouseEvent<HTMLAnchorElement>) => {
    if (!tileRef.current) return;
    const rect = tileRef.current.getBoundingClientRect();
    const x = (e.clientX - rect.left) / rect.width - 0.5;
    const y = (e.clientY - rect.top) / rect.height - 0.5;
    tileRef.current.style.transform = `perspective(1000px) rotateX(${(-y * 5.5).toFixed(2)}deg) rotateY(${(x * 6.5).toFixed(2)}deg)`;
  };

  const handleMouseLeave = () => {
    if (tileRef.current) {
      tileRef.current.style.transform = '';
    }
  };

  return (
    <Link
      ref={tileRef}
      href={`/products?category=${encodeURIComponent(cat.name)}`}
      onMouseMove={handleMouseMove}
      onMouseLeave={handleMouseLeave}
      className="group relative flex h-full min-h-[164px] flex-col justify-between overflow-hidden rounded-2xl border border-slate-200/80 bg-[#041229] p-3.5 text-white shadow-[0_12px_36px_rgba(4,18,41,0.12)] transition-[transform,box-shadow,border-color] duration-300 ease-out hover:border-[#F45E0C]/60 hover:shadow-[0_24px_54px_rgba(4,18,41,0.22)] sm:min-h-[240px] sm:rounded-3xl sm:p-6 lg:min-h-[340px]"
    >
      <img
        src={imgSrc}
        alt={cat.name}
        onError={() => {
          if (imgSrc !== DEFAULT_CATEGORY_FALLBACK) setFailedUrl(candidateImg);
        }}
        className="absolute inset-0 h-full w-full object-cover opacity-55 transition-transform duration-700 ease-out group-hover:scale-110 group-hover:opacity-65"
      />
      <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#041229] via-[#041229]/65 to-[#061838]/30 transition-colors duration-300 group-hover:via-[#0B4392]/45" />

      {/* Top Metadata Strip */}
      <div className="relative z-10 flex items-center justify-between gap-1.5 sm:gap-2">
        <span className="truncate rounded-full border border-white/20 bg-white/10 px-2 py-0.5 font-mono text-[8.5px] font-semibold uppercase tracking-wider text-slate-200 backdrop-blur-md sm:px-3 sm:py-1 sm:text-[10px] sm:tracking-widest">
          0{index + 1} · {descriptor.eyebrow}
        </span>
        <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-white/20 bg-white/10 text-white backdrop-blur-md transition-all duration-300 group-hover:rotate-12 group-hover:border-[#F45E0C] group-hover:bg-[#F45E0C] sm:h-9 sm:w-9">
          <ArrowUpRight className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
        </span>
      </div>

      {/* Bottom Title, Live Count & Brands */}
      <div className="relative z-10 mt-auto space-y-1 pt-5 sm:space-y-2 sm:pt-12">
        <h3 className="font-display text-lg font-bold tracking-tight text-white sm:text-2xl lg:text-3xl">
          {cat.name}
        </h3>
        <p className="line-clamp-2 max-w-md text-[11px] leading-snug text-slate-300 sm:line-clamp-none sm:text-xs sm:leading-relaxed">
          {cat.description && cat.description.trim() ? cat.description : descriptor.tagline}
        </p>

        <div className="flex flex-wrap items-center gap-1.5 pt-1 sm:gap-2 sm:pt-2">
          <span className="rounded-full bg-[#F45E0C] px-2 py-0.5 font-mono text-[9.5px] font-bold text-white sm:px-2.5 sm:text-[10px]">
            {cat.productCount} {cat.productCount === 1 ? 'Product' : 'Products'}
          </span>
          {cat.brands.slice(0, 3).map((brand, bIdx) => (
            <span
              key={brand}
              className={`${
                bIdx > 0 ? 'hidden sm:inline-flex' : 'inline-flex'
              } rounded-full border border-white/15 bg-white/10 px-2 py-0.5 font-mono text-[9.5px] text-slate-200 backdrop-blur-xs sm:px-2.5 sm:text-[10px]`}
            >
              {brand}
            </span>
          ))}
        </div>
      </div>
    </Link>
  );
}

export function CategoryShowcaseGrid({ categories, products }: CategoryShowcaseGridProps) {
  const sectionRef = useRef<HTMLElement | null>(null);
  const supported = getSupportedCategories(categories, products);

  useEffect(() => {
    const el = sectionRef.current;
    if (!el || supported.length === 0) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

    const ctx = gsap.context(() => {
      gsap.from('.cc-cat-reveal', {
        y: 18,
        opacity: 0,
        duration: 0.9,
        stagger: 0.08,
        ease: 'power2.out',
        clearProps: 'transform,opacity',
        scrollTrigger: {
          trigger: el,
          start: 'top 84%',
          once: true,
        },
      });
    }, sectionRef);

    return () => ctx.revert();
  }, [supported.length]);

  if (supported.length === 0) return null;

  const count = supported.length;
  const gridClass =
    count === 1
      ? 'grid-cols-1'
      : count === 2
        ? 'grid-cols-2'
        : count === 3
          ? 'grid-cols-2 lg:grid-cols-3'
          : count === 4
            ? 'grid-cols-2 lg:grid-cols-4'
            : count === 5
              ? 'grid-cols-2 lg:grid-cols-6'
              : 'grid-cols-2 lg:grid-cols-3';

  return (
    <section
      id="catalog-start"
      ref={sectionRef}
      className="mx-auto max-w-[1320px] px-3 py-10 min-[380px]:px-4 sm:px-8 sm:py-16 lg:py-20"
    >
      <div className="cc-cat-reveal mb-6 flex flex-wrap items-end justify-between gap-3 sm:mb-10 sm:gap-4">
        <div>
          <div className="inline-flex items-center gap-2 font-mono text-[10px] font-semibold uppercase tracking-[0.2em] text-[#0B4392] sm:text-[11px] sm:tracking-[0.22em]">
            <Layers className="h-3.5 w-3.5 text-[#F45E0C]" />
            Hardware Architecture
          </div>
          <h2 className="mt-1.5 font-display text-2xl font-bold tracking-tight text-[#0B1220] sm:mt-2 sm:text-3xl lg:text-4xl">
            Explore by Category
          </h2>
          <p className="mt-1 max-w-xl text-xs text-slate-500 sm:mt-1.5 sm:text-sm">
            Live categories stocked at Computer Channel — hover to inspect depth and jump straight to verified models.
          </p>
        </div>

        <Link
          href="/products"
          className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-4 py-2 text-xs font-bold text-[#0B1220] shadow-2xs transition hover:border-[#0B4392] hover:text-[#0B4392] sm:px-5 sm:py-2.5"
        >
          View All Hardware
          <ChevronRight className="h-4 w-4" />
        </Link>
      </div>

      <div className={`grid gap-2.5 min-[380px]:gap-3 sm:gap-5 ${gridClass}`}>
        {supported.map((cat, idx) => {
          const spanClass =
            count === 5 ? (idx < 2 ? 'lg:col-span-3' : 'lg:col-span-2') : undefined;
          return (
            <div key={cat._id} className={`cc-cat-reveal ${spanClass || ''}`}>
              <InteractiveCategoryTile cat={cat} index={idx} />
            </div>
          );
        })}
      </div>
    </section>
  );
}
