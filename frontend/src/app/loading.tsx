import { Cpu } from 'lucide-react';

export default function GlobalLoading() {
  return (
    <div className="min-h-screen flex flex-col items-center justify-center bg-[#041229] text-white">
      <div className="flex flex-col items-center gap-4">
        <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-[#0B4392] to-[#1D4ED8] shadow-lg shadow-blue-900/40 animate-pulse">
          <Cpu className="h-7 w-7 text-white" />
        </div>
        <div className="font-mono text-xs uppercase tracking-[0.25em] text-slate-300">
          Loading Computer Channel...
        </div>
      </div>
    </div>
  );
}
