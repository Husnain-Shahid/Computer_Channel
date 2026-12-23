import Link from 'next/link';
import { ArrowRight, Cpu } from 'lucide-react';
import { StoreNavbar } from '@/components/store/StoreNavbar';
import { StoreFooter } from '@/components/store/StoreFooter';

export default function NotFoundPage() {
  return (
    <div className="min-h-screen flex flex-col bg-white text-slate-900">
      <StoreNavbar />
      <main className="flex flex-1 items-center justify-center px-4 py-20">
        <div className="max-w-lg rounded-3xl border border-slate-200 bg-slate-50/70 p-10 text-center shadow-xs">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[#041229] text-[#F45E0C]">
            <Cpu className="h-7 w-7" />
          </div>
          <div className="mt-4 font-mono text-xs font-bold uppercase tracking-[0.25em] text-[#0B4392]">
            Error 404
          </div>
          <h1 className="mt-2 font-display text-3xl font-bold tracking-tight text-[#0B1220]">
            Page Not Found
          </h1>
          <p className="mt-2 text-sm text-slate-600">
            The hardware configuration or page you requested could not be found in Computer Channel.
          </p>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <Link
              href="/"
              className="inline-flex items-center gap-2 rounded-full bg-[#F45E0C] px-6 py-2.5 text-xs font-bold text-white transition hover:bg-[#D94E04]"
            >
              Return Home <ArrowRight className="h-3.5 w-3.5" />
            </Link>
            <Link
              href="/products"
              className="rounded-full border border-slate-300 bg-white px-6 py-2.5 text-xs font-bold text-slate-700 transition hover:border-[#0B4392] hover:text-[#0B4392]"
            >
              Browse Catalogue
            </Link>
          </div>
        </div>
      </main>
      <StoreFooter />
    </div>
  );
}
