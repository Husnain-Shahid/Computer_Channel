import type { ReactNode } from 'react';
import { RoleRoute } from '@/components/auth/RoleGuard';
import { StoreNavbar } from '@/components/store/StoreNavbar';
import { StoreFooter } from '@/components/store/StoreFooter';

export const metadata = { robots: { index: false } };

export default function CustomerLayout({ children }: { children: ReactNode }) {
  return (
    <RoleRoute role="customer">
      <div className="min-h-screen flex flex-col overflow-x-clip bg-slate-50 text-slate-900">
        <StoreNavbar />
        <main className="mx-auto w-full max-w-6xl flex-1 px-3 py-5 min-[380px]:px-4 sm:px-6 sm:py-8">
          {children}
        </main>
        <StoreFooter />
      </div>
    </RoleRoute>
  );
}
