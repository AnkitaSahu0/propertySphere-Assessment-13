'use client';

import React from 'react';
import Link from 'next/link';
import { ShieldAlert } from 'lucide-react';
import { useAuth } from '@/providers/AppProviders';
import { formatRoleLabel } from '@/lib/format';

interface PortalGuardProps {
  allowedRoles?: string[];
  children: React.ReactNode;
}

export function PortalGuard({ allowedRoles, children }: PortalGuardProps) {
  const { user, isReady } = useAuth();

  if (!isReady) {
    return (
      <div className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
        <div className="h-48 animate-pulse rounded-2xl border border-[#E5E0D8] bg-white" />
      </div>
    );
  }

  if (!user) {
    return (
      <div className="mx-auto max-w-xl px-4 py-20 text-center">
        <div className="rounded-2xl border border-[#E5E0D8] bg-white p-10 shadow-sm">
          <ShieldAlert className="mx-auto h-10 w-10 text-[#B87D2B]" />
          <h1 className="font-display mt-4 text-3xl font-bold text-[#0B1220]">Sign In Required</h1>
          <p className="mt-2 text-sm text-[#64748B]">
            Please sign in with your PropertySphere account to open this operational workspace.
          </p>
          <div className="mt-6 flex justify-center gap-3">
            <Link
              href="/auth/login"
              className="rounded-lg bg-[#0B1220] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#1E293B]"
            >
              Sign In
            </Link>
            <Link
              href="/auth/register"
              className="rounded-lg border border-[#E5E0D8] px-5 py-2.5 text-sm font-semibold text-[#0B1220] hover:bg-[#FAF8F4]"
            >
              Create Account
            </Link>
          </div>
        </div>
      </div>
    );
  }

  if (allowedRoles && !allowedRoles.includes(user.role)) {
    return (
      <div className="mx-auto max-w-xl px-4 py-20 text-center">
        <div className="rounded-2xl border border-[#E5E0D8] bg-white p-10 shadow-sm">
          <ShieldAlert className="mx-auto h-10 w-10 text-red-600" />
          <h1 className="font-display mt-4 text-3xl font-bold text-[#0B1220]">Access Restricted</h1>
          <p className="mt-2 text-sm text-[#64748B]">
            Signed in as <span className="font-semibold text-[#0B1220]">{formatRoleLabel(user.role)}</span>.
            This workspace is reserved for authorized roles only.
          </p>
          <Link
            href="/listings"
            className="mt-6 inline-block rounded-lg bg-[#0B1220] px-5 py-2.5 text-sm font-semibold text-white"
          >
            Return to Residences
          </Link>
        </div>
      </div>
    );
  }

  return <>{children}</>;
}
