'use client';

import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, FileSignature, RefreshCw, ShieldAlert } from 'lucide-react';
import { apiFetch, ApiClientError } from '@/lib/api';
import { formatDate, formatInr } from '@/lib/format';
import { useAuth } from '@/providers/AppProviders';
import { PortalGuard } from '@/components/PortalGuard';
import { StatusBadge } from '@/components/StatusBadge';

interface LeaseRow {
  id: string;
  property_title: string;
  unit_number: string;
  tenant_name: string;
  owner_name: string;
  start_date: string;
  end_date: string;
  monthly_rent: string;
  security_deposit: string;
  status: string;
  signed_by_tenant_at: string | null;
  signed_by_owner_at: string | null;
  esign_status: string | null;
  sandbox_notice: string | null;
}

export default function LeasesPage() {
  const { user } = useAuth();
  const qc = useQueryClient();
  const [banner, setBanner] = useState<{ tone: 'ok' | 'err'; text: string } | null>(null);

  const { data: leases = [], isLoading } = useQuery({
    queryKey: ['leases'],
    queryFn: () => apiFetch<LeaseRow[]>('/leases'),
  });

  const signMut = useMutation({
    mutationFn: (id: string) => apiFetch(`/leases/${id}/sign`, { method: 'POST', body: JSON.stringify({}) }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['leases'] });
      setBanner({
        tone: 'ok',
        text: 'Sandbox signature recorded (Non-binding evaluation record).',
      });
    },
    onError: (err) =>
      setBanner({ tone: 'err', text: err instanceof ApiClientError ? err.message : 'Sign failed' }),
  });

  const activateMut = useMutation({
    mutationFn: (id: string) => apiFetch(`/leases/${id}/activate`, { method: 'POST' }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['leases'] });
      setBanner({
        tone: 'ok',
        text: 'Lease activated! Monthly rent schedules and deposit escrow ledger initialized.',
      });
    },
    onError: (err) =>
      setBanner({ tone: 'err', text: err instanceof ApiClientError ? err.message : 'Activation blocked' }),
  });

  const renewMut = useMutation({
    mutationFn: (lease: LeaseRow) => {
      const end = new Date(`${String(lease.end_date).slice(0, 10)}T00:00:00Z`);
      end.setUTCFullYear(end.getUTCFullYear() + 1);
      return apiFetch(`/leases/${lease.id}/renew`, {
        method: 'POST',
        body: JSON.stringify({
          newEndDate: end.toISOString().slice(0, 10),
          newMonthlyRent: Math.round(Number(lease.monthly_rent) * 1.05),
        }),
      });
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['leases'] });
      setBanner({ tone: 'ok', text: '12-month renewal lease drafted (+5% rent adjustment).' });
    },
    onError: (err) =>
      setBanner({ tone: 'err', text: err instanceof ApiClientError ? err.message : 'Renewal failed' }),
  });

  const terminateMut = useMutation({
    mutationFn: (id: string) => apiFetch(`/leases/${id}/terminate`, { method: 'POST' }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['leases'] });
      setBanner({ tone: 'ok', text: 'Lease terminated and unit returned to vacant inventory.' });
    },
    onError: (err) =>
      setBanner({ tone: 'err', text: err instanceof ApiClientError ? err.message : 'Termination failed' }),
  });

  const isOwnerOrAdmin = user?.role === 'owner' || user?.role === 'admin';

  return (
    <PortalGuard>
      <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8 space-y-6">
        <div className="border-b border-[#E5E0D8] pb-6">
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[#B87D2B]">
            Contract Execution
          </p>
          <h1 className="font-display mt-1 text-3xl font-bold text-[#0B1220] sm:text-4xl">
            Lease Lifecycle &amp; Renewal Center
          </h1>
          <p className="mt-2 text-xs text-[#64748B]">
            E-signature envelopes operate in non-binding sandbox mode. Active leases strictly enforce
            unit-level overlap prevention.
          </p>
        </div>

        {banner && (
          <div
            className={`rounded-xl border px-4 py-3 text-sm font-medium ${
              banner.tone === 'ok'
                ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                : 'border-red-200 bg-red-50 text-red-900'
            }`}
          >
            {banner.text}
          </div>
        )}

        {isLoading ? (
          <div className="h-44 animate-pulse rounded-2xl border border-[#E5E0D8] bg-white" />
        ) : leases.length === 0 ? (
          <div className="rounded-2xl border border-[#E5E0D8] bg-white p-10 text-center text-sm text-[#64748B]">
            No lease agreements associated with your account.
          </div>
        ) : (
          <div className="space-y-4">
            {leases.map((l) => (
              <div
                key={l.id}
                className="rounded-2xl border border-[#E5E0D8] bg-white p-6 shadow-xs"
              >
                <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
                  <div>
                    <div className="flex items-center gap-3">
                      <h2 className="font-display text-2xl font-bold text-[#0B1220]">
                        {l.property_title} · Unit {l.unit_number}
                      </h2>
                      <StatusBadge status={l.status} />
                    </div>
                    <p className="mt-1 text-xs text-[#64748B]">
                      Lessee: <strong className="text-[#0B1220]">{l.tenant_name}</strong> · Owner:{' '}
                      <strong className="text-[#0B1220]">{l.owner_name}</strong>
                    </p>
                  </div>

                  <div className="text-left sm:text-right">
                    <div className="text-xl font-bold text-[#0B1220] tabular-nums">
                      {formatInr(l.monthly_rent)}/mo
                    </div>
                    <div className="text-xs text-[#64748B]">
                      Deposit: {formatInr(l.security_deposit)}
                    </div>
                  </div>
                </div>

                <div className="mt-4 grid grid-cols-1 gap-3 rounded-xl bg-[#FAF8F4] p-4 text-xs sm:grid-cols-4">
                  <div>
                    <span className="text-[#64748B]">Term</span>
                    <div className="mt-0.5 font-semibold text-[#0B1220]">
                      {formatDate(l.start_date)} → {formatDate(l.end_date)}
                    </div>
                  </div>
                  <div>
                    <span className="text-[#64748B]">Tenant Signature (Sandbox)</span>
                    <div className="mt-0.5 font-semibold text-[#0B1220]">
                      {l.signed_by_tenant_at ? `Signed ${formatDate(l.signed_by_tenant_at)}` : 'Pending'}
                    </div>
                  </div>
                  <div>
                    <span className="text-[#64748B]">Owner Signature (Sandbox)</span>
                    <div className="mt-0.5 font-semibold text-[#0B1220]">
                      {l.signed_by_owner_at ? `Signed ${formatDate(l.signed_by_owner_at)}` : 'Pending'}
                    </div>
                  </div>
                  <div>
                    <span className="text-[#64748B]">Envelope Status</span>
                    <div className="mt-0.5 font-semibold capitalize text-[#0B1220]">
                      {l.esign_status || 'N/A'}
                    </div>
                  </div>
                </div>

                <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
                  <span className="inline-flex items-center gap-1.5 text-[11px] text-[#64748B]">
                    <ShieldAlert className="h-3.5 w-3.5 text-[#B87D2B]" />
                    {l.sandbox_notice || 'SANDBOX NON-BINDING SIGNATURE'}
                  </span>

                  <div className="flex flex-wrap gap-2">
                    {(l.status === 'pending_signature' || l.status === 'draft') && (
                      <button
                        type="button"
                        onClick={() => signMut.mutate(l.id)}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-[#B87D2B] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#9E6820] cursor-pointer"
                      >
                        <FileSignature className="h-3.5 w-3.5" /> Sign in Sandbox
                      </button>
                    )}
                    {isOwnerOrAdmin && (l.status === 'pending_signature' || l.status === 'draft') && (
                      <button
                        type="button"
                        onClick={() => activateMut.mutate(l.id)}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-[#0B1220] px-3.5 py-2 text-xs font-semibold text-[#D49B42] hover:bg-[#1E293B] cursor-pointer"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" /> Activate Lease
                      </button>
                    )}
                    {isOwnerOrAdmin && l.status === 'active' && (
                      <>
                        <button
                          type="button"
                          onClick={() => renewMut.mutate(l)}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-[#E5E0D8] px-3.5 py-2 text-xs font-semibold text-[#0B1220] hover:bg-[#FAF8F4] cursor-pointer"
                        >
                          <RefreshCw className="h-3.5 w-3.5" /> Draft 12m Renewal
                        </button>
                        <button
                          type="button"
                          onClick={() => terminateMut.mutate(l.id)}
                          className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2 text-xs font-semibold text-red-700 hover:bg-red-100 cursor-pointer"
                        >
                          Terminate
                        </button>
                      </>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </PortalGuard>
  );
}
