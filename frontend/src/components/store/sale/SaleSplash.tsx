'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Flame, X } from 'lucide-react';
import { Countdown } from '@/components/store/sale/Countdown';
import { useActiveSales } from '@/hooks/useActiveSales';

export function SaleSplash() {
  const pathname = usePathname();
  const { liveSales, serverNow } = useActiveSales();
  const [openEventId, setOpenEventId] = useState<string | null>(null);

  const splashEvent = liveSales.find((ev) => ev.showSplash);

  useEffect(() => {
    if (!splashEvent || pathname==='/shop' || pathname?.startsWith('/admin')) {
      setOpenEventId(null);
      return;
    }
    const key = `cc_sale_splash_${splashEvent._id}`;
    try {
      if (!sessionStorage.getItem(key)) {
        setOpenEventId(splashEvent._id);
      }
    } catch {
      setOpenEventId(splashEvent._id);
    }
  }, [splashEvent, pathname]);

  const closePopup = () => {
    if (splashEvent) {
      try {
        sessionStorage.setItem(`cc_sale_splash_${splashEvent._id}`, '1');
      } catch {
        // Ignore storage errors
      }
    }
    setOpenEventId(null);
  };

  useEffect(() => {
    if (!openEventId) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closePopup();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [openEventId]);

  if (!openEventId || !splashEvent || splashEvent._id !== openEventId) {
    return null;
  }

  const themeColor = splashEvent.themeColor || '#ff6a00';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={splashEvent.title}
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-4 backdrop-blur-xs"
      onClick={closePopup}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="relative w-full max-w-lg overflow-hidden rounded-3xl border border-white/25 text-center text-white shadow-2xl"
        style={{
          background: `linear-gradient(145deg, #041229 0%, ${themeColor} 100%)`,
        }}
      >
        {splashEvent.bannerImage && (
          <img
            src={splashEvent.bannerImage}
            alt={splashEvent.title}
            className="absolute inset-0 h-full w-full object-cover opacity-25"
          />
        )}

        <button
          type="button"
          autoFocus
          onClick={closePopup}
          aria-label="Close sale popup"
          className="absolute right-4 top-4 z-20 rounded-full border border-white/30 bg-black/30 p-2 text-white transition hover:bg-black/50"
        >
          <X className="h-4 w-4" />
        </button>

        <div className="relative z-10 flex flex-col items-center px-6 py-10 sm:px-10 sm:py-12 space-y-4">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-white/30 bg-white/15 px-3.5 py-1 text-xs font-extrabold uppercase tracking-wider backdrop-blur-md">
            <Flame className="h-3.5 w-3.5 text-amber-300" />
            {splashEvent.badgeText || 'SALE'}
          </span>

          <h2 className="text-3xl sm:text-4xl font-extrabold tracking-tight">
            {splashEvent.title}
          </h2>

          {splashEvent.tagline && (
            <p className="max-w-md text-sm text-white/90">{splashEvent.tagline}</p>
          )}

          {(splashEvent.maxDiscount ?? 0) > 0 && (
            <div className="rounded-2xl bg-black/25 px-5 py-2 text-xl sm:text-2xl font-black tracking-wide text-amber-300">
              UP TO {splashEvent.maxDiscount}% OFF
            </div>
          )}

          <div className="pt-1">
            <Countdown targetDate={splashEvent.endDate} serverNow={serverNow} />
          </div>

          <Link
            href={`/sale/${splashEvent.slug}`}
            onClick={closePopup}
            className="mt-2 inline-flex items-center justify-center rounded-full bg-white px-8 py-3 text-sm font-extrabold text-slate-900 shadow-lg transition hover:scale-105"
          >
            Shop Now
          </Link>
        </div>
      </div>
    </div>
  );
}
