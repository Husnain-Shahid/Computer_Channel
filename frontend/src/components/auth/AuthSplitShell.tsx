import type { ReactNode } from 'react';
import Link from 'next/link';
import { Cpu, PackageCheck, ShieldCheck, Truck } from 'lucide-react';

interface AuthSplitShellProps {
  children: ReactNode;
  badgeText?: string;
}

const FEATURES = [
  {
    icon: PackageCheck,
    title: 'Real-time hardware inventory',
    description: 'Browse live stock across laptops, desktops, GPUs, CPUs, SSDs, and peripherals.',
  },
  {
    icon: Truck,
    title: 'Live order & invoice tracking',
    description: 'Follow every order from confirmation to delivery with instant digital invoices.',
  },
  {
    icon: ShieldCheck,
    title: 'Role-secured store platform',
    description: 'Protected customer accounts and dedicated administrator inventory control.',
  },
];

export function AuthSplitShell({ children, badgeText }: AuthSplitShellProps) {
  return (
    <div className="min-h-screen grid lg:grid-cols-[44%_56%] bg-white">
      {/* Left Brand Panel */}
      <aside className="relative hidden flex-col justify-between overflow-hidden bg-[#041229] px-10 py-10 text-white lg:flex">
        <div className="pointer-events-none absolute -top-24 -left-24 h-72 w-72 rounded-full bg-[#1D4ED8]/25 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-24 -right-24 h-72 w-72 rounded-full bg-[#F45E0C]/15 blur-3xl" />

        <div className="relative z-10">
          <Link href="/" className="group inline-flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-[#0B4392] to-[#1D4ED8] shadow-lg shadow-blue-900/40 transition-transform group-hover:scale-105">
              <Cpu className="h-5 w-5 text-white" />
            </span>
            <span className="font-display text-lg font-bold tracking-tight text-white">
              Computer Channel
            </span>
          </Link>

          <div className="mt-12">
            {badgeText && (
              <span className="mb-3 inline-block rounded-full border border-[#F45E0C]/40 bg-[#F45E0C]/10 px-3.5 py-1 font-mono text-[11px] font-semibold uppercase tracking-widest text-[#F45E0C]">
                {badgeText}
              </span>
            )}
            <h2 className="font-display text-2xl font-bold leading-snug text-white">
              Join the <span className="text-[#F45E0C]">digital revolution</span> in smart PC retail
            </h2>
          </div>

          <div className="mt-10 space-y-6">
            {FEATURES.map((item) => {
              const Icon = item.icon;
              return (
                <div key={item.title} className="flex items-start gap-4">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-white/10 bg-white/5 text-slate-200">
                    <Icon className="h-5 w-5 text-[#F45E0C]" />
                  </div>
                  <div>
                    <h3 className="font-display text-sm font-bold text-white">{item.title}</h3>
                    <p className="mt-0.5 text-sm leading-relaxed text-slate-400">
                      {item.description}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="relative z-10 font-mono text-[11px] uppercase tracking-wider text-slate-500">
          Computer Channel · Smart Storefront
        </div>
      </aside>

      {/* Right Form Panel */}
      <main className="flex flex-col justify-center bg-white px-6 py-10 sm:px-12 lg:px-20">
        <div className="mx-auto w-full max-w-md">
          <div className="mb-8 flex items-center justify-between lg:hidden">
            <Link href="/" className="inline-flex items-center gap-2.5">
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-[#0B4392] to-[#1D4ED8] text-white">
                <Cpu className="h-5 w-5" />
              </span>
              <span className="font-display text-base font-bold text-[#0B1220]">
                Computer Channel
              </span>
            </Link>
            {badgeText && (
              <span className="rounded-full bg-blue-50 px-2.5 py-1 font-mono text-[10px] font-semibold uppercase text-[#0B4392]">
                {badgeText}
              </span>
            )}
          </div>

          {children}
        </div>
      </main>
    </div>
  );
}
