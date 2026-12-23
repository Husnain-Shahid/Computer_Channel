'use client';

import { useState, type FormEvent } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { AlertCircle, Eye, EyeOff, Loader2 } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { formatApiError } from '@/lib/apiClient';
import { AuthSplitShell } from './AuthSplitShell';

interface LoginFormProps {
  isAdminPortal?: boolean;
}

export function LoginForm({ isAdminPortal = false }: LoginFormProps) {
  const { login } = useAuth();
  const router = useRouter();
  const searchParams = useSearchParams();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);

    try {
      const user = await login(email.trim(), password);
      const nextPath = searchParams.get('next');

      if (user.role === 'admin') {
        const target =
          nextPath && nextPath.startsWith('/admin') ? nextPath : '/admin/dashboard';
        router.replace(target);
      } else {
        const target =
          nextPath && !nextPath.startsWith('/admin') ? nextPath : '/';
        router.replace(target);
      }
    } catch (err) {
      setError(formatApiError(err, 'Invalid email or password'));
    } finally {
      setSubmitting(false);
    }
  };

  const nextQuery = searchParams.get('next');
  const registerHref = nextQuery
    ? `/register?next=${encodeURIComponent(nextQuery)}`
    : '/register';

  return (
    <AuthSplitShell badgeText={isAdminPortal ? 'Administrator Portal' : undefined}>
      <div>
        <h1 className="text-3xl font-bold tracking-tight text-slate-900">
          {isAdminPortal ? 'Admin Sign In' : 'Welcome back'}
        </h1>
        <p className="mt-2 text-sm text-slate-500">
          {isAdminPortal
            ? 'Sign in with your administrator credentials to manage Computer Channel.'
            : 'Sign in to shop hardware, manage your cart, and track orders.'}
        </p>
      </div>

      {error && (
        <div
          role="alert"
          className="mt-6 flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      <form onSubmit={handleSubmit} className="mt-8 space-y-5">
        <div>
          <label
            htmlFor="login-email"
            className="block text-sm font-medium text-slate-700"
          >
            Email address
          </label>
          <input
            id="login-email"
            type="email"
            required
            autoComplete="email"
            placeholder="you@example.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="mt-1.5 w-full rounded-lg border border-slate-200 bg-[#EFF4FF] px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-600/20"
          />
        </div>

        <div>
          <div className="flex items-center justify-between">
            <label
              htmlFor="login-password"
              className="block text-sm font-medium text-slate-700"
            >
              Password
            </label>
          </div>
          <div className="relative mt-1.5">
            <input
              id="login-password"
              type={showPassword ? 'text' : 'password'}
              required
              autoComplete="current-password"
              placeholder="Enter your password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full rounded-lg border border-slate-200 bg-[#EFF4FF] px-3.5 py-2.5 pr-10 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-600/20"
            />
            <button
              type="button"
              onClick={() => setShowPassword((prev) => !prev)}
              aria-label={showPassword ? 'Hide password' : 'Show password'}
              className="absolute inset-y-0 right-0 flex items-center pr-3 text-slate-400 hover:text-slate-600"
            >
              {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
          </div>
        </div>

        <button
          type="submit"
          disabled={submitting}
          className="flex w-full items-center justify-center gap-2 rounded-lg bg-gradient-to-r from-[#0B4392] to-[#1D4ED8] px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:from-[#09387B] hover:to-[#1E40AF] disabled:cursor-not-allowed disabled:opacity-60"
        >
          {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
          {submitting ? 'Signing in...' : 'Log in'}
        </button>
      </form>

      <div className="mt-6 flex flex-col gap-2 text-sm text-slate-500">
        {!isAdminPortal && (
          <p>
            New to Computer Channel?{' '}
            <Link
              href={registerHref}
              className="font-semibold text-[#F45E0C] hover:text-[#D94E04]"
            >
              Create an account
            </Link>
          </p>
        )}
        <p>
          <Link href="/" className="text-slate-500 hover:text-slate-800">
            ← Back to store catalog
          </Link>
        </p>
      </div>
    </AuthSplitShell>
  );
}
