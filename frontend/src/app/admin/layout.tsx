import type { ReactNode } from 'react';
import { RoleRoute } from '@/components/auth/RoleGuard';
import { AdminShell } from '@/components/admin/AdminShell';

export const metadata = { robots: { index: false } };

export default function AdminLayout({ children }: { children: ReactNode }) {
  return (
    <RoleRoute role="admin">
      <AdminShell>{children}</AdminShell>
    </RoleRoute>
  );
}
