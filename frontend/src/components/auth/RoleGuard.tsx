'use client';

import { useEffect, type ReactNode } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { ShieldAlert } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import type { UserRole } from '@/types';

function SessionLoadingScreen() {
  return (
    <div className="min-h-[60vh] flex items-center justify-center p-6">
      <div className="flex items-center gap-3 rounded-xl border border-slate-200 bg-white px-5 py-4 shadow-sm">
        <span className="h-4 w-4 animate-spin rounded-full border-2 border-blue-600 border-t-transparent" />
        <span className="text-sm font-medium text-slate-600">Verifying session...</span>
      </div>
    </div>
  );
}

export function ForbiddenView({ message }: { message?: string }) {
  const { user } = useAuth();
  const homeHref = user?.role === 'admin' ? '/admin/dashboard' : '/';

  return (
    <div className="min-h-[70vh] flex items-center justify-center bg-slate-50 px-4">
      <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-sm">
        <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-xl bg-red-50 text-red-600">
          <ShieldAlert className="h-6 w-6" />
        </div>
        <h1 className="text-xl font-bold text-slate-900">403 — Access Denied</h1>
        <p className="mt-2 text-sm text-slate-600">
          {message || 'You do not have permission to access this page.'}
        </p>
        <div className="mt-6 flex justify-center gap-3">
          <Link
            href={homeHref}
            className="rounded-lg bg-blue-700 px-4 py-2 text-sm font-semibold text-white transition hover:bg-blue-800"
          >
            {user?.role === 'admin' ? 'Go to Admin Dashboard' : 'Return to Store'}
          </Link>
        </div>
      </div>
    </div>
  );
}

export function ProtectedRoute({ children }: { children: ReactNode }) {
  const { user, loading } = useAuth();
  const router = useRouter();
  const pathname = usePathname();

  useEffect(() => {
    if (!loading && !user) {
      const nextParam = pathname ? `?next=${encodeURIComponent(pathname)}` : '';
      router.replace(`/login${nextParam}`);
    }
  }, [loading, user, pathname, router]);

  if (loading || !user) {
    return <SessionLoadingScreen />;
  }

  return <>{children}</>;
}

export function RoleRoute({
  role,
  children,
}: {
  role: UserRole;
  children: ReactNode;
}) {
  const { user, loading } = useAuth();
  const router = useRouter();
  const pathname = usePathname();

  useEffect(() => {
    if (!loading && !user) {
      const loginBase = role === 'admin' ? '/admin/login' : '/login';
      const nextParam = pathname ? `?next=${encodeURIComponent(pathname)}` : '';
      router.replace(`${loginBase}${nextParam}`);
    }
  }, [loading, user, role, pathname, router]);

  if (loading || !user) {
    return <SessionLoadingScreen />;
  }

  if (user.role !== role) {
    const msg =
      role === 'admin'
        ? 'Administrator privileges are required to view the management console.'
        : 'Administrator accounts cannot access customer shopping, cart, or checkout routes.';
    return <ForbiddenView message={msg} />;
  }

  return <>{children}</>;
}
