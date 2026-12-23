'use client';

import { reportMetric } from '@/components/StoreMetrics';
import { useEffect } from 'react';
import Link from 'next/link';
import { AlertTriangle, RotateCcw } from 'lucide-react';
import { StoreNavbar } from '@/components/store/StoreNavbar';
import { StoreFooter } from '@/components/store/StoreFooter';

export default function GlobalErrorPage({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    reportMetric('render-error');
  }, [error]);

  return (
    <div className="min-h-screen flex flex-col bg-white text-slate-900">
      <StoreNavbar />
      <main className="flex flex-1 items-center justify-center px-4 py-20">
        <div className="max-w-lg rounded-3xl border border-slate-200 bg-slate-50/80 p-10 text-center">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-red-50 text-red-600">
            <AlertTriangle className="h-7 w-7" />
          </div>
          <h1 className="mt-4 font-display text-2xl font-bold text-[#0B1220]">
            Something went wrong
          </h1>
          <p className="mt-2 text-sm text-slate-600">
            An unexpected rendering issue occurred. You can retry loading this view or return to the main storefront.
          </p>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <button
              type="button"
              onClick={reset}
              className="inline-flex items-center gap-2 rounded-full bg-[#0B4392] px-6 py-2.5 text-xs font-bold text-white transition hover:bg-[#093575]"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Try Again
            </button>
            <Link
              href="/"
              className="rounded-full border border-slate-300 bg-white px-6 py-2.5 text-xs font-bold text-slate-700"
            >
              Store Home
            </Link>
          </div>
        </div>
      </main>
      <StoreFooter />
    </div>
  );
}
