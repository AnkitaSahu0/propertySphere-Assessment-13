'use client';

import React from 'react';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { ArrowRight, Bell, Calendar, CreditCard, FileText, KeyRound, Wrench } from 'lucide-react';
import { apiFetch } from '@/lib/api';
import { formatDate, formatInr } from '@/lib/format';
import { PortalGuard } from '@/components/PortalGuard';
import { StatusBadge } from '@/components/StatusBadge';

export default function TenantHubPage() {
  const { data: applications = [] } = useQuery({
    queryKey: ['tenant-applications'],
    queryFn: () =>
      apiFetch<
        Array<{
          id: string;
          property_title: string;
          unit_number: string;
          desired_start_date: string;
          status: string;
        }>
      >('/applications'),
  });

  const { data: visits = [] } = useQuery({
    queryKey: ['tenant-visits'],
    queryFn: () =>
      apiFetch<
        Array<{
          id: string;
          property_title: string;
          unit_number: string;
          scheduled_at: string;
          status: string;
        }>
      >('/visits'),
  });

  const { data: leases = [] } = useQuery({
    queryKey: ['tenant-leases'],
    queryFn: () =>
      apiFetch<
        Array<{
          id: string;
          property_title: string;
          unit_number: string;
          start_date: string;
          end_date: string;
          monthly_rent: string;
          status: string;
        }>
      >('/leases'),
  });

  const { data: schedules = [] } = useQuery({
    queryKey: ['tenant-rent'],
    queryFn: () =>
      apiFetch<
        Array<{
          id: string;
          billing_period: string;
          due_date: string;
          amount_due: string;
          late_fee: string;
          amount_paid: string;
          status: string;
        }>
      >('/rent-schedules'),
  });

  const { data: notifications = [] } = useQuery({
    queryKey: ['tenant-notifications'],
    queryFn: () =>
      apiFetch<Array<{ id: string; title: string; body: string; created_at: string }>>('/notifications'),
  });

  const activeLease = leases.find((l) => l.status === 'active');
  const nextDue = schedules.find((s) => s.status === 'overdue' || s.status === 'due');

  return (
    <PortalGuard allowedRoles={['prospective_tenant', 'active_tenant', 'admin']}>
      <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8 space-y-8">
        <div className="flex flex-col justify-between gap-4 border-b border-[#E5E0D8] pb-6 sm:flex-row sm:items-end">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[#B87D2B]">
              Resident Workspace
            </p>
            <h1 className="font-display mt-1 text-3xl font-bold text-[#0B1220] sm:text-4xl">
              Tenant Hub &amp; Residence Overview
            </h1>
          </div>
          <div className="flex flex-wrap gap-2">
            <Link
              href="/payments"
              className="inline-flex items-center gap-2 rounded-xl bg-[#0B1220] px-4 py-2.5 text-sm font-semibold text-white"
            >
              <CreditCard className="h-4 w-4 text-[#D49B42]" /> Pay Rent
            </Link>
            <Link
              href="/maintenance"
              className="inline-flex items-center gap-2 rounded-xl border border-[#E5E0D8] bg-white px-4 py-2.5 text-sm font-semibold text-[#0B1220]"
            >
              <Wrench className="h-4 w-4 text-[#B87D2B]" /> Request Repair
            </Link>
          </div>
        </div>

        {/* Top Summary Cards */}
        <div className="grid grid-cols-1 gap-5 md:grid-cols-3">
          <div className="rounded-2xl border border-[#E5E0D8] bg-[#0B1220] p-6 text-white">
            <div className="flex items-center justify-between">
              <span className="text-xs uppercase tracking-wider text-[#D49B42]">Active Tenancy</span>
              <KeyRound className="h-5 w-5 text-[#D49B42]" />
            </div>
            {activeLease ? (
              <>
                <div className="font-display mt-3 text-2xl font-bold">{activeLease.property_title}</div>
                <p className="mt-1 text-xs text-[#94A3B8]">
                  Unit {activeLease.unit_number} · {formatDate(activeLease.start_date)} –{' '}
                  {formatDate(activeLease.end_date)}
                </p>
                <div className="mt-4 text-xl font-bold tabular-nums">
                  {formatInr(activeLease.monthly_rent)}
                  <span className="text-xs font-normal text-[#94A3B8]">/mo</span>
                </div>
              </>
            ) : (
              <div className="mt-4 text-sm text-[#94A3B8]">
                No active lease yet. Track pending applications below or{' '}
                <Link href="/listings" className="text-[#D49B42] underline">
                  browse residences
                </Link>
                .
              </div>
            )}
          </div>

          <div className="rounded-2xl border border-[#E5E0D8] bg-white p-6">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wider text-[#64748B]">
                Next Rent Obligation
              </span>
              <CreditCard className="h-5 w-5 text-[#B87D2B]" />
            </div>
            {nextDue ? (
              <>
                <div className="mt-3 flex items-center justify-between">
                  <span className="text-2xl font-bold text-[#0B1220] tabular-nums">
                    {formatInr(
                      Number(nextDue.amount_due) + Number(nextDue.late_fee) - Number(nextDue.amount_paid)
                    )}
                  </span>
                  <StatusBadge status={nextDue.status} />
                </div>
                <p className="mt-1 text-xs text-[#64748B]">
                  Period {nextDue.billing_period} · Due {formatDate(nextDue.due_date)}
                </p>
                <Link
                  href="/payments"
                  className="mt-4 inline-flex items-center gap-1 text-xs font-semibold text-[#B87D2B]"
                >
                  Proceed to Payment <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </>
            ) : (
              <p className="mt-4 text-sm text-[#64748B]">All current rent schedules are settled.</p>
            )}
          </div>

          <div className="rounded-2xl border border-[#E5E0D8] bg-white p-6">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wider text-[#64748B]">
                Notifications
              </span>
              <Bell className="h-5 w-5 text-[#B87D2B]" />
            </div>
            <div className="mt-3 space-y-2.5">
              {notifications.length === 0 ? (
                <p className="text-sm text-[#64748B]">No recent alerts.</p>
              ) : (
                notifications.slice(0, 3).map((n) => (
                  <div key={n.id} className="border-b border-[#F1EDE5] pb-2 last:border-none">
                    <div className="text-xs font-bold text-[#0B1220]">{n.title}</div>
                    <div className="text-xs text-[#64748B] line-clamp-2">{n.body}</div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>

        {/* Applications & Visits */}
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <div className="rounded-2xl border border-[#E5E0D8] bg-white p-6">
            <div className="flex items-center gap-2">
              <FileText className="h-5 w-5 text-[#B87D2B]" />
              <h2 className="font-display text-2xl font-bold text-[#0B1220]">My Applications</h2>
            </div>
            <div className="mt-4 space-y-3">
              {applications.length === 0 ? (
                <p className="text-sm text-[#64748B]">No submitted applications.</p>
              ) : (
                applications.map((a) => (
                  <div
                    key={a.id}
                    className="flex items-center justify-between rounded-xl border border-[#F1EDE5] bg-[#FAF8F4] p-4"
                  >
                    <div>
                      <div className="font-semibold text-[#0B1220]">{a.property_title}</div>
                      <div className="text-xs text-[#64748B]">
                        Unit {a.unit_number} · Target {formatDate(a.desired_start_date)}
                      </div>
                    </div>
                    <StatusBadge status={a.status} />
                  </div>
                ))
              )}
            </div>
          </div>

          <div className="rounded-2xl border border-[#E5E0D8] bg-white p-6">
            <div className="flex items-center gap-2">
              <Calendar className="h-5 w-5 text-[#B87D2B]" />
              <h2 className="font-display text-2xl font-bold text-[#0B1220]">Scheduled Tours</h2>
            </div>
            <div className="mt-4 space-y-3">
              {visits.length === 0 ? (
                <p className="text-sm text-[#64748B]">No scheduled site visits.</p>
              ) : (
                visits.map((v) => (
                  <div
                    key={v.id}
                    className="flex items-center justify-between rounded-xl border border-[#F1EDE5] bg-[#FAF8F4] p-4"
                  >
                    <div>
                      <div className="font-semibold text-[#0B1220]">{v.property_title}</div>
                      <div className="text-xs text-[#64748B]">
                        Unit {v.unit_number} · {new Date(v.scheduled_at).toLocaleString('en-IN')}
                      </div>
                    </div>
                    <StatusBadge status={v.status} />
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      </div>
    </PortalGuard>
  );
}
