'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Building2, Eye, EyeOff, Lock } from 'lucide-react';
import { useAuth } from '@/providers/AppProviders';
import { ApiClientError } from '@/lib/api';

const ROLE_REDIRECT: Record<string, string> = {
  owner: '/owner',
  broker: '/broker',
  prospective_tenant: '/tenant',
  active_tenant: '/tenant',
  facility_manager: '/maintenance',
  admin: '/admin',
};

export default function LoginPage() {
  const router = useRouter();
  const { login } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const user = await login(email, password);
      router.push(ROLE_REDIRECT[user.role] || '/listings');
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Unable to sign in');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto flex min-h-[78vh] max-w-md items-center px-4 py-12">
      <div className="w-full rounded-2xl border border-[#E5E0D8] bg-white p-8 shadow-sm">
        <div className="flex items-center gap-2.5">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#0B1220] text-[#D49B42]">
            <Building2 className="h-5 w-5" />
          </div>
          <div>
            <h1 className="font-display text-2xl font-bold text-[#0B1220]">Sign In</h1>
            <p className="text-xs text-[#64748B]">Access your PropertySphere workspace</p>
          </div>
        </div>

        {error && (
          <div className="mt-5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs font-medium text-red-800">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-6 space-y-4">
          <div>
            <label htmlFor="login-email" className="block text-xs font-semibold text-[#334155]">
              Email Address
            </label>
            <input
              id="login-email"
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="name@company.com"
              className="mt-1.5 w-full rounded-xl border border-[#E5E0D8] bg-[#FAF8F4] px-3.5 py-2.5 text-sm focus:border-[#B87D2B] focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="login-password" className="block text-xs font-semibold text-[#334155]">
              Password
            </label>
            <div className="relative mt-1.5">
              <input
                id="login-password"
                type={showPassword ? 'text' : 'password'}
                required
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter your password"
                className="w-full rounded-xl border border-[#E5E0D8] bg-[#FAF8F4] px-3.5 py-2.5 pr-10 text-sm focus:border-[#B87D2B] focus:outline-none"
              />
              <button
                type="button"
                aria-label="Toggle password visibility"
                onClick={() => setShowPassword((s) => !s)}
                className="absolute right-3 top-2.5 text-[#64748B] hover:text-[#0B1220]"
              >
                {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#0B1220] py-3 text-sm font-semibold text-white hover:bg-[#1E293B] disabled:opacity-50 cursor-pointer"
          >
            <Lock className="h-4 w-4 text-[#D49B42]" />
            {submitting ? 'Signing In...' : 'Sign In'}
          </button>
        </form>

        <p className="mt-6 text-center text-xs text-[#64748B]">
          New to PropertySphere?{' '}
          <Link href="/auth/register" className="font-semibold text-[#B87D2B] hover:underline">
            Create an account
          </Link>
        </p>
      </div>
    </div>
  );
}
