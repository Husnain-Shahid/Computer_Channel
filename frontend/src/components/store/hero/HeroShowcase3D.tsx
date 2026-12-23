'use client';

import { useEffect, useRef, useState } from 'react';
import { useLightweightMode } from '@/hooks/useLightweightMode';
import dynamic from 'next/dynamic';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { ArrowRight, FastForward, Play } from 'lucide-react';
import { LAPTOP_FINISHES } from '../webgl/modelOptions';
import type { HeroMotionState } from '@/components/store/webgl/R3FLaptopStage';
import { ShaderImmersionOverlay } from '@/components/store/hero/ShaderImmersionOverlay';
import { WatchFilmModal } from '@/components/store/hero/WatchFilmModal';
import { MagneticButton } from '@/components/store/ui/MagneticButton';
import type { Product } from '@/types';

const R3FLaptopStage = dynamic(
  () => import('@/components/store/webgl/R3FLaptopStage').then((m) => m.R3FLaptopStage),
  { ssr: false }
);

gsap.registerPlugin(ScrollTrigger);

interface HeroShowcase3DProps {
  featuredProducts?: Product[];
}

const SCENE_LABELS = [
  '01 · Bezel-Less Showcase',
  '02 · Entering Display',
  '03 · Inside Store Platform',
];

export function HeroShowcase3D({ featuredProducts: _featuredProducts = [] }: HeroShowcase3DProps) {
  void _featuredProducts;
  const lightweight = useLightweightMode();
  const [finishIdx, setFinishIdx] = useState(0);
  const [filmOpen, setFilmOpen] = useState(false);

  const [introDone, setIntroDone] = useState(false);
  const [sceneIdx, setSceneIdx] = useState(0);

  const sectionRef = useRef<HTMLElement | null>(null);
  const leftCopyRef = useRef<HTMLDivElement | null>(null);
  const motionRef = useRef<HeroMotionState>({ entranceProgress: 0, scrollProgress: 0, hoverX: 0 });
  const sceneIdxRef = useRef(0);
  const entranceTweenRef = useRef<gsap.core.Tween | null>(null);
  const scrollTriggerRef = useRef<ScrollTrigger | null>(null);

  const selectedFinish = LAPTOP_FINISHES[finishIdx] || LAPTOP_FINISHES[0];

  // Scene 1 Opening + Continuous Video-Like Scroll Zoom into Full-Screen Laptop
  useEffect(() => {
    const sectionEl = sectionRef.current;
    if (!sectionEl) return;

    if (lightweight) return;
    const ctx = gsap.context(() => {
      entranceTweenRef.current = gsap.to(motionRef.current, {
        entranceProgress: 1,
        duration: 1.8,
        ease: 'power2.out',
        onComplete: () => setIntroDone(true),
      });

      if (leftCopyRef.current) {
        gsap.fromTo(
          leftCopyRef.current.children,
          { opacity: 0, y: 18 },
          {
            opacity: 1,
            y: 0,
            duration: 0.9,
            stagger: 0.08,
            delay: 0.4,
            ease: 'power2.out',
          }
        );
      }

      const motion = motionRef.current;
      scrollTriggerRef.current = ScrollTrigger.create({
        trigger: sectionEl,
        start: 'top top',
        end: () => '+=' + (window.innerWidth < 768 ? 720 : Math.min(2100, window.innerHeight * 2.2)),
        pin: true,
        scrub: 0.35,
        anticipatePin: 1,
        animation: gsap.to(motion, {
          scrollProgress: 1,
          ease: 'none',
          onUpdate: () => {
            const p = motion.scrollProgress;

            if (leftCopyRef.current) {
              const introOpacity = Math.max(0, 1 - p / 0.24);
              const introShift = Math.min(30, (p / 0.24) * 30);
              leftCopyRef.current.style.opacity = introOpacity.toFixed(3);
              leftCopyRef.current.style.transform = `translate3d(0, -${introShift.toFixed(1)}px, 0)`;
              leftCopyRef.current.style.pointerEvents = introOpacity > 0.25 ? 'auto' : 'none';
            }

            const nextScene = p < 0.12 ? 0 : p < 0.48 ? 1 : 2;
            if (nextScene !== sceneIdxRef.current) {
              sceneIdxRef.current = nextScene;
              setSceneIdx(nextScene);
            }
          },
        }),
      });
    }, sectionRef);

    return () => {
      scrollTriggerRef.current?.kill(true);
      scrollTriggerRef.current = null;
      ctx.revert();
      entranceTweenRef.current = null;
      if (leftCopyRef.current) gsap.set(leftCopyRef.current, { clearProps: 'opacity,transform,pointerEvents' });
    };
  }, [lightweight]);

  const handleSkipIntro = () => {
    if (entranceTweenRef.current) {
      entranceTweenRef.current.progress(1);
    }
    motionRef.current.entranceProgress = 1;
    setIntroDone(true);
    if (leftCopyRef.current) {
      gsap.set(leftCopyRef.current.children, { opacity: 1, y: 0 });
    }
  };

  const handleSkipToCatalog = () => {
    handleSkipIntro();
    const st = scrollTriggerRef.current;
    if (st) {
      window.scrollTo({ top: st.end + 40, behavior: 'smooth' });
      return;
    }
    const target = document.getElementById('catalog-start');
    target?.scrollIntoView({ behavior: 'instant' });
  };

  const handleMouseMove = (e: React.MouseEvent<HTMLElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    if (!rect.width) return;
    const nx = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    motionRef.current.hoverX = Math.max(-1, Math.min(1, nx));
  };

  const handleMouseLeave = () => {
    motionRef.current.hoverX = 0;
  };

  return (
    <div className="relative w-full">
      <section
        ref={sectionRef}
        onMouseMove={handleMouseMove}
        onMouseLeave={handleMouseLeave}
        className="cc-hero-section relative flex min-h-[100svh] w-full flex-col justify-between overflow-hidden bg-[#041229] text-white lg:h-[100svh] lg:min-h-[680px]"
      >
        {/* Clean Atmospheric Studio Lighting (Zero Background Grids) */}
        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_78%_58%_at_68%_46%,rgba(37,99,235,0.22),transparent_72%),radial-gradient(ellipse_48%_48%_at_18%_82%,rgba(244,94,12,0.08),transparent_68%),linear-gradient(180deg,#041229_0%,#071836_55%,#0B1220_100%)]" />

        {/* Full-Bleed Bezel-Less 3D Laptop Canvas (Scroll-Only Video Zoom) */}
        <div className="absolute inset-0 z-10">
          {lightweight ? (
            <div aria-hidden="true" className="absolute left-1/2 top-[13%] w-[65%] max-w-xl -translate-x-1/2 lg:left-[73%] lg:top-[28%] lg:w-[42%]">
              <div className="grid aspect-video place-items-center rounded-t-xl border-[6px] bg-gradient-to-br from-blue-500 via-blue-900 to-slate-950 shadow-2xl" style={{ borderColor: selectedFinish.swatchHex }}>
                <span className="font-display text-lg font-bold text-white lg:text-3xl">Computer Channel</span>
              </div>
              <div className="-mx-[8%] h-3 rounded-b-xl" style={{ background: selectedFinish.swatchHex }} />
            </div>
          ) : <R3FLaptopStage
            product={null}
            finish={selectedFinish}
            motionRef={motionRef}
          />}
        </div>

        {/* Full-Screen Inside-Laptop Store Technology Sequence */}
        {!lightweight && <ShaderImmersionOverlay
          motionRef={motionRef}
          onSkipToCatalog={handleSkipToCatalog}
        />}

        {/* Minimalist Uncrowded Entry Headline */}
        <div className="pointer-events-none relative z-20 mx-auto flex w-full max-w-[1320px] flex-1 items-end px-3 pt-16 pb-3 sm:px-8 sm:pt-20 sm:pb-6 lg:items-center lg:py-8">
          <div
            ref={leftCopyRef}
            className="cc-hero-copy flex w-full max-w-lg flex-col items-start space-y-3 rounded-2xl border border-white/10 bg-[#041229]/65 p-4 backdrop-blur-md will-change-transform sm:space-y-4 sm:p-6 lg:space-y-6 lg:border-0 lg:bg-transparent lg:p-0 lg:backdrop-blur-none"
          >
            <div className="inline-flex items-center gap-2 font-mono text-[10px] font-semibold uppercase tracking-[0.26em] text-blue-300/90 sm:text-[11px]">
              <span className="h-1.5 w-1.5 rounded-full bg-[#F45E0C]" />
              Computer Channel
            </div>

            <h1 className="cc-hero-title font-display text-3xl font-bold leading-[1.04] tracking-tight text-white sm:text-5xl xl:text-[62px]">
              Modern Hardware.{' '}
              <span className="block text-slate-300/95">Powered Online.</span>
            </h1>

            <p className="max-w-md text-xs leading-relaxed text-slate-300/90 sm:text-sm lg:text-base">
              An interactive digital showroom built for laptops, workstations, gaming equipment, and verified computing technology.
            </p>

            <div className="cc-hero-actions flex flex-wrap items-center gap-2.5 pt-1 sm:gap-3">
              <MagneticButton>
                <button
                  type="button"
                  onClick={handleSkipToCatalog}
                  className="group inline-flex h-10 items-center gap-2 rounded-full bg-[#F45E0C] px-5 text-xs font-bold text-white shadow-[0_12px_30px_rgba(244,94,12,0.3)] transition-all duration-300 hover:bg-[#D94E04] sm:h-12 sm:gap-2.5 sm:px-7 sm:text-sm"
                >
                  <span>Explore Store</span>
                  <ArrowRight className="h-3.5 w-3.5 transition-transform duration-200 group-hover:translate-x-1 sm:h-4 sm:w-4" />
                </button>
              </MagneticButton>

              <MagneticButton strength={0.2}>
                <button
                  type="button"
                  onClick={() => setFilmOpen(true)}
                  className="group inline-flex h-10 items-center gap-2 rounded-full border border-white/20 bg-white/[0.06] px-4 text-xs font-semibold text-white backdrop-blur-md transition-all duration-200 hover:border-white/40 hover:bg-white/[0.12] sm:h-12 sm:gap-2.5 sm:px-6 sm:text-sm"
                >
                  <span className="flex h-5 w-5 items-center justify-center rounded-full bg-white text-[#041229] transition-transform group-hover:scale-110 sm:h-6 sm:w-6">
                    <Play className="ml-0.5 h-2.5 w-2.5 fill-current sm:h-3 sm:w-3" />
                  </span>
                  <span>Watch Film</span>
                </button>
              </MagneticButton>

              <div className="ml-1 flex items-center gap-1.5">
                {LAPTOP_FINISHES.map((fin, idx) => (
                  <button
                    key={fin.id}
                    type="button"
                    onClick={() => setFinishIdx(idx)}
                    title={fin.label}
                    aria-label={`Preview ${fin.label} finish`}
                    className={`flex h-6 w-6 items-center justify-center rounded-full border transition-all ${
                      idx === finishIdx
                        ? 'scale-110 border-[#F45E0C]'
                        : 'border-white/20 opacity-75 hover:opacity-100'
                    }`}
                  >
                    <span
                      className="h-3.5 w-3.5 rounded-full"
                      style={{ backgroundColor: fin.swatchHex }}
                    />
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>

        {/* Minimal Bottom HUD Bar */}
        <div className="relative z-30 mx-auto flex w-full max-w-[1320px] items-center justify-between gap-2 px-4 pb-3.5 sm:px-8 sm:pb-5">
          <div className="hidden items-center gap-2 font-mono text-[10px] uppercase tracking-widest text-slate-400 sm:inline-flex">
            <span className="h-1.5 w-1.5 rounded-full bg-[#F45E0C]" />
            <span>{SCENE_LABELS[lightweight ? 0 : sceneIdx]}</span>
          </div>

          <div className="flex flex-col items-center gap-1 sm:mx-auto">
            <span className="font-mono text-[9.5px] uppercase tracking-[0.24em] text-slate-400">
              Scroll
            </span>
            <div className="relative h-5 w-[1px] overflow-hidden bg-white/15">
              <span className="animate-cc-scroll-line absolute inset-x-0 top-0 h-2.5 bg-gradient-to-b from-transparent via-[#F45E0C] to-transparent" />
            </div>
          </div>

          <div className="flex items-center gap-2">
            {!lightweight && !introDone && (
              <button
                type="button"
                onClick={handleSkipIntro}
                className="inline-flex items-center gap-1 rounded-full border border-white/15 bg-white/5 px-3 py-1 font-mono text-[10px] font-semibold text-slate-200 backdrop-blur-md transition hover:border-[#F45E0C] hover:text-white"
              >
                <FastForward className="h-3 w-3" />
                Skip
              </button>
            )}
            <button
              type="button"
              onClick={handleSkipToCatalog}
              className="inline-flex items-center gap-1 rounded-full border border-white/15 bg-white/5 px-3 py-1 font-mono text-[10px] font-semibold text-slate-200 backdrop-blur-md transition hover:border-white/35 hover:text-white"
            >
              Shop ↓
            </button>
          </div>
        </div>

        <WatchFilmModal
          open={filmOpen}
          onClose={() => setFilmOpen(false)}
          product={null}
        />
      </section>
    </div>
  );
}
