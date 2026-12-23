import { Suspense } from 'react';
import { LoginForm } from '@/components/auth/LoginForm';

export default function AdminLoginPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-white" />}>
      <LoginForm isAdminPortal />
    </Suspense>
  );
}
