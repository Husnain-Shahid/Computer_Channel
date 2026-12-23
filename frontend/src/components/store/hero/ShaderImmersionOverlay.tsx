'use client';

import { useEffect, useRef } from 'react';
import { useViewportActive } from '@/hooks/useAdaptiveGraphics';
import type { HeroMotionState } from '@/components/store/webgl/R3FLaptopStage';

interface ShaderImmersionOverlayProps {
  motionRef: React.MutableRefObject<HeroMotionState>;
  onSkipToCatalog: () => void;
}

const TECHNOLOGY_CHAPTERS = [
  {
    key: 'Live Inventory Engine',
    value: 'Real-Time Showroom Sync',
    note: 'Every laptop, workstation, GPU, and accessory displayed reflects verified shelf availability in real time.',
  },
  {
    key: '360° Digital Showroom',
    value: 'Inspect Architecture Online',
    note: 'Zoom seamlessly into displays, explore finishes, and check hardware ergonomics right inside your browser.',
  },
  {
    key: 'Verified Invoices & Grading',
    value: 'Transparent Pricing & Warranty',
    note: 'Clean original vs. sale pricing with formal digital invoices and inspected used condition metrics.',
  },
  {
    key: 'Express Fulfillment',
    value: 'Live Order Tracking',
    note: 'Instant cart persistence, saved addresses, and live dispatch updates straight to your doorstep.',
  },
];

/**
 * Full-Screen In-Laptop Video-Like Immersion:
 * Activates smoothly as the 3D laptop display fills the screen (scroll 0.45 -> 1.0),
 * scrubbing 4 technology chapters inside the display as the user scrolls down/up.
 */
export function ShaderImmersionOverlay({
  motionRef,
  onSkipToCatalog,
}: ShaderImmersionOverlayProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const bloomARef = useRef<HTMLDivElement | null>(null);
  const bloomBRef = useRef<HTMLDivElement | null>(null);
  const progressBarRef = useRef<HTMLDivElement | null>(null);
  const chapterLabelRef = useRef<HTMLSpanElement | null>(null);
  const cardRefs = useRef<Array<HTMLDivElement | null>>([]);

  const active = useViewportActive(containerRef);
  useEffect(() => {
    if (!active) return;
    let rafId = 0;
    let lastProgress = -1;

    const tick = () => {
      const sp = motionRef.current.scrollProgress;
      if (Math.abs(sp - lastProgress) > 0.0004) {
        lastProgress = sp;
        // Seamless entry as laptop display hits full viewport; holds through release into store catalog
        const reveal = Math.min(1, Math.max(0, (sp - 0.44) / 0.12));
        const localProgress = Math.min(1, Math.max(0, (sp - 0.48) / 0.48));

        const el = containerRef.current;
        if (el) {
          if (reveal <= 0.01) {
            el.style.opacity = '0';
            el.style.visibility = 'hidden';
            el.style.pointerEvents = 'none';
          } else {
            el.style.visibility = 'visible';
            el.style.opacity = reveal.toFixed(3);
            el.style.pointerEvents = reveal > 0.35 ? 'auto' : 'none';
          }
        }

        if (reveal > 0.01) {
          if (bloomARef.current) {
            const shift = (localProgress - 0.5) * 90;
            const scale = 0.94 + localProgress * 0.22;
            bloomARef.current.style.transform = `translate3d(${shift.toFixed(1)}px, 0, 0) scale(${scale.toFixed(3)})`;
          }
          if (bloomBRef.current) {
            const shift = (0.5 - localProgress) * 70;
            bloomBRef.current.style.transform = `translate3d(${shift.toFixed(1)}px, 0, 0)`;
          }
          if (progressBarRef.current) {
            progressBarRef.current.style.width = `${Math.max(4, localProgress * 100).toFixed(1)}%`;
          }

          const activeIdx = Math.min(3, Math.floor(localProgress * 4));
          if (chapterLabelRef.current) {
            chapterLabelRef.current.textContent = `Playing inside Computer Channel · 0${activeIdx + 1} / 04`;
          }

          cardRefs.current.forEach((card, idx) => {
            if (!card) return;
            const threshold = idx * 0.16;
            const itemVis = Math.min(1, Math.max(0, (localProgress - threshold) / 0.24));
            const isHighlighted = idx <= activeIdx;
            card.style.opacity = (0.25 + itemVis * 0.75).toFixed(3);
            card.style.transform = `translate3d(0, ${((1 - itemVis) * 16).toFixed(1)}px, 0)`;
            card.style.borderColor = isHighlighted
              ? 'rgba(244, 94, 12, 0.45)'
              : 'rgba(255, 255, 255, 0.14)';
          });
        }
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [active, motionRef]);

  return (
    <div
      ref={containerRef}
      style={{ opacity: 0, visibility: 'hidden', pointerEvents: 'none' }}
      className="pointer-events-none absolute inset-0 z-20 flex flex-col justify-center overflow-hidden bg-gradient-to-br from-[#041229]/95 via-[#071f47]/95 to-[#0b1220]/95"
    >
      {/* Subtle Full-Screen Display Rim */}
      <div className="pointer-events-none absolute inset-2 sm:inset-4 rounded-2xl sm:rounded-3xl border border-white/10" />

      {/* Calm Atmospheric Light Blooms */}
      <div
        ref={bloomARef}
        className="pointer-events-none absolute -top-24 left-1/4 h-[500px] w-[500px] rounded-full opacity-75 blur-3xl will-change-transform"
        style={{
          background:
            'radial-gradient(circle, rgba(96,165,250,0.32) 0%, rgba(29,78,216,0.14) 45%, transparent 72%)',
        }}
      />
      <div
        ref={bloomBRef}
        className="pointer-events-none absolute -bottom-24 right-1/4 h-[460px] w-[460px] rounded-full opacity-60 blur-3xl will-change-transform"
        style={{
          background:
            'radial-gradient(circle, rgba(244,94,12,0.18) 0%, rgba(191,219,254,0.12) 50%, transparent 75%)',
        }}
      />

      {/* Inside-Screen Film Showcase */}
      <div className="relative z-10 mx-auto w-full max-w-[1140px] px-4 sm:px-8 lg:px-10">
        <div className="mb-4 flex flex-wrap items-end justify-between gap-3 sm:mb-7 sm:gap-4">
          <div className="max-w-2xl">
            <span
              ref={chapterLabelRef}
              className="font-mono text-[10px] font-semibold uppercase tracking-[0.2em] text-[#F45E0C] sm:text-[11px]"
            >
              Playing inside Computer Channel · 01 / 04
            </span>
            <h2 className="cc-immersion-title mt-1.5 font-display text-2xl font-bold tracking-tight text-white sm:mt-2 sm:text-4xl lg:text-5xl">
              An Intelligent Storefront Built Online.
            </h2>
            <p className="mt-1.5 text-xs leading-relaxed text-slate-300 sm:mt-2 sm:text-sm">
              Keep scrolling to explore how our digital platform powers real-time inventory before entering the catalog below.
            </p>
          </div>

          <button
            type="button"
            onClick={onSkipToCatalog}
            className="pointer-events-auto shrink-0 rounded-full border border-white/25 bg-white/10 px-4 py-2 font-mono text-[10px] font-semibold uppercase tracking-wider text-white backdrop-blur-md transition hover:border-[#F45E0C] hover:bg-[#F45E0C] sm:text-[11px]"
          >
            Enter Store ↓
          </button>
        </div>

        {/* Sequential Video Chapters Inside the Display */}
        <div className="cc-immersion-grid grid grid-cols-1 gap-2.5 sm:grid-cols-2 sm:gap-4">
          {TECHNOLOGY_CHAPTERS.map((chapter, idx) => (
            <div
              key={chapter.key}
              ref={(el) => {
                cardRefs.current[idx] = el;
              }}
              style={{ opacity: 0.25, transform: 'translate3d(0, 16px, 0)' }}
              className="cc-immersion-card rounded-2xl border border-white/15 bg-white/[0.06] p-3.5 backdrop-blur-md transition-colors duration-300 will-change-transform sm:p-5"
            >
              <div className="font-mono text-[9.5px] font-semibold uppercase tracking-[0.18em] text-blue-200 sm:text-[10px]">
                0{idx + 1} · {chapter.key}
              </div>
              <div className="mt-1 font-display text-sm font-bold tracking-tight text-white sm:mt-1.5 sm:text-lg">
                {chapter.value}
              </div>
              <p className="mt-1 line-clamp-2 text-[11px] leading-relaxed text-slate-300 sm:line-clamp-none sm:text-xs">
                {chapter.note}
              </p>
            </div>
          ))}
        </div>

        {/* Synchronized Video Playback Bar */}
        <div className="mt-5 flex items-center gap-3 sm:mt-8 sm:gap-4">
          <span className="font-mono text-[10px] uppercase tracking-widest text-slate-400">
            Playback
          </span>
          <div className="h-1 flex-1 overflow-hidden rounded-full bg-white/15">
            <div
              ref={progressBarRef}
              className="h-full rounded-full bg-gradient-to-r from-[#60a5fa] via-[#1D4ED8] to-[#F45E0C]"
              style={{ width: '4%' }}
            />
          </div>
          <span className="hidden font-mono text-[10px] text-slate-300 sm:inline">
            Scroll down to enter products
          </span>
        </div>
      </div>
    </div>
  );
}
