'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Building2 } from 'lucide-react';
import { useAuth } from '@/providers/AppProviders';
import { ApiClientError } from '@/lib/api';

export default function RegisterPage() {
  const router = useRouter();
  const { register } = useAuth();
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [role, setRole] = useState<'prospective_tenant' | 'owner' | 'broker'>('prospective_tenant');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const user = await register({ fullName, email, phone: phone || undefined, role, password });
      router.push(user.role === 'owner' ? '/owner' : user.role === 'broker' ? '/broker' : '/tenant');
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Unable to register');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto flex min-h-[82vh] max-w-md items-center px-4 py-12">
      <div className="w-full rounded-2xl border border-[#E5E0D8] bg-white p-8 shadow-sm">
        <div className="flex items-center gap-2.5">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#0B1220] text-[#D49B42]">
            <Building2 className="h-5 w-5" />
          </div>
          <div>
            <h1 className="font-display text-2xl font-bold text-[#0B1220]">Create Account</h1>
            <p className="text-xs text-[#64748B]">Join PropertySphere for leasing &amp; estate management</p>
          </div>
        </div>

        {error && (
          <div className="mt-5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs font-medium text-red-800">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-6 space-y-4">
          <div>
            <label className="block text-xs font-semibold text-[#334155]">Full Name</label>
            <input
              type="text"
              required
              minLength={2}
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              className="mt-1.5 w-full rounded-xl border border-[#E5E0D8] bg-[#FAF8F4] px-3.5 py-2.5 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#334155]">Email Address</label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="mt-1.5 w-full rounded-xl border border-[#E5E0D8] bg-[#FAF8F4] px-3.5 py-2.5 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#334155]">Phone (Optional)</label>
            <input
              type="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              className="mt-1.5 w-full rounded-xl border border-[#E5E0D8] bg-[#FAF8F4] px-3.5 py-2.5 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#334155]">Account Role</label>
            <select
              value={role}
              onChange={(e) => setRole(e.target.value as 'prospective_tenant' | 'owner' | 'broker')}
              className="mt-1.5 w-full rounded-xl border border-[#E5E0D8] bg-[#FAF8F4] px-3.5 py-2.5 text-sm"
            >
              <option value="prospective_tenant">Prospective Tenant</option>
              <option value="owner">Property Owner</option>
              <option value="broker">Leasing Broker</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#334155]">Password (min 8 chars)</label>
            <input
              type="password"
              required
              minLength={8}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="mt-1.5 w-full rounded-xl border border-[#E5E0D8] bg-[#FAF8F4] px-3.5 py-2.5 text-sm"
            />
          </div>
          <button
            type="submit"
            disabled={submitting}
            className="w-full rounded-xl bg-[#0B1220] py-3 text-sm font-semibold text-white hover:bg-[#1E293B] disabled:opacity-50 cursor-pointer"
          >
            {submitting ? 'Creating Account...' : 'Create Account'}
          </button>
        </form>

        <p className="mt-6 text-center text-xs text-[#64748B]">
          Already registered?{' '}
          <Link href="/auth/login" className="font-semibold text-[#B87D2B] hover:underline">
            Sign In
          </Link>
        </p>
      </div>
    </div>
  );
}
