'use client';

import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CreditCard, Receipt, ShieldCheck } from 'lucide-react';
import { apiFetch, ApiClientError } from '@/lib/api';
import { formatDate, formatInr } from '@/lib/format';
import { PortalGuard } from '@/components/PortalGuard';
import { StatusBadge } from '@/components/StatusBadge';

interface RentScheduleRow {
  id: string;
  lease_id: string;
  property_title: string;
  unit_number: string;
  tenant_name: string;
  billing_period: string;
  due_date: string;
  amount_due: string;
  late_fee: string;
  amount_paid: string;
  status: string;
}

interface PaymentRow {
  id: string;
  property_title: string;
  unit_number: string;
  amount: string;
  payment_type: string;
  provider_reference: string;
  status: string;
  paid_at: string | null;
  created_at: string;
}

interface DepositRow {
  id: string;
  property_title: string;
  unit_number: string;
  tenant_name: string;
  held_amount: string;
  deducted_amount: string;
  refunded_amount: string;
  status: string;
}

export default function PaymentsPage() {
  const qc = useQueryClient();
  const [banner, setBanner] = useState<{ tone: 'ok' | 'err'; text: string } | null>(null);

  const { data: schedules = [] } = useQuery({
    queryKey: ['rent-schedules'],
    queryFn: () => apiFetch<RentScheduleRow[]>('/rent-schedules'),
  });

  const { data: payments = [] } = useQuery({
    queryKey: ['payments'],
    queryFn: () => apiFetch<PaymentRow[]>('/payments'),
  });

  const { data: deposits = [] } = useQuery({
    queryKey: ['deposits'],
    queryFn: () => apiFetch<DepositRow[]>('/deposits'),
  });

  const payMut = useMutation({
    mutationFn: (s: RentScheduleRow) => {
      const remaining = Number(s.amount_due) + Number(s.late_fee) - Number(s.amount_paid);
      const idempotencyKey = `ui-pay-${s.id}-${Date.now()}`;
      return apiFetch('/payments/pay-rent', {
        method: 'POST',
        headers: { 'Idempotency-Key': idempotencyKey },
        body: JSON.stringify({
          rentScheduleId: s.id,
          amount: remaining,
          idempotencyKey,
        }),
      });
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['rent-schedules'] });
      qc.invalidateQueries({ queryKey: ['payments'] });
      setBanner({ tone: 'ok', text: 'Sandbox rent payment recorded and ledger updated.' });
    },
    onError: (err) => {
      setBanner({
        tone: 'err',
        text: err instanceof ApiClientError ? err.message : 'Payment processing failed.',
      });
    },
  });

  return (
    <PortalGuard allowedRoles={['owner', 'active_tenant', 'admin']}>
      <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8 space-y-10">
        <div className="border-b border-[#E5E0D8] pb-6">
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[#B87D2B]">
            Financial Ledger
          </p>
          <h1 className="font-display mt-1 text-3xl font-bold text-[#0B1220] sm:text-4xl">
            Rent Schedules, Payments &amp; Security Deposits
          </h1>
          <p className="mt-2 text-xs text-[#64748B]">
            All payments run through our evaluation payment sandbox with duplicate-charge protection.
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

        {/* Rent Schedules */}
        <section>
          <div className="flex items-center gap-2">
            <CreditCard className="h-5 w-5 text-[#B87D2B]" />
            <h2 className="font-display text-2xl font-bold text-[#0B1220]">Monthly Rent Schedule</h2>
          </div>

          <div className="mt-4 overflow-x-auto rounded-2xl border border-[#E5E0D8] bg-white">
            <table className="min-w-full divide-y divide-[#F1EDE5] text-sm">
              <thead className="bg-[#FAF8F4] text-left text-xs font-semibold uppercase tracking-wider text-[#64748B]">
                <tr>
                  <th className="px-4 py-3">Period</th>
                  <th className="px-4 py-3">Residence &amp; Unit</th>
                  <th className="px-4 py-3">Due Date</th>
                  <th className="px-4 py-3">Rent + Late Fee</th>
                  <th className="px-4 py-3">Paid</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F1EDE5]">
                {schedules.map((s) => {
                  const total = Number(s.amount_due) + Number(s.late_fee);
                  const balance = Math.max(0, total - Number(s.amount_paid));
                  return (
                    <tr key={s.id}>
                      <td className="px-4 py-3 font-semibold tabular-nums">{s.billing_period}</td>
                      <td className="px-4 py-3">
                        <div className="font-medium text-[#0B1220]">{s.property_title}</div>
                        <div className="text-xs text-[#64748B]">
                          Unit {s.unit_number} · {s.tenant_name}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-xs">{formatDate(s.due_date)}</td>
                      <td className="px-4 py-3 tabular-nums font-medium">
                        {formatInr(s.amount_due)}
                        {Number(s.late_fee) > 0 && (
                          <span className="ml-1 text-xs text-red-700">(+{formatInr(s.late_fee)})</span>
                        )}
                      </td>
                      <td className="px-4 py-3 tabular-nums text-emerald-700 font-semibold">
                        {formatInr(s.amount_paid)}
                      </td>
                      <td className="px-4 py-3">
                        <StatusBadge status={s.status} />
                      </td>
                      <td className="px-4 py-3 text-right">
                        {s.status !== 'paid' && balance > 0 ? (
                          <button
                            type="button"
                            onClick={() => payMut.mutate(s)}
                            disabled={payMut.isPending}
                            className="rounded-lg bg-[#0B1220] px-3 py-1.5 text-xs font-semibold text-[#D49B42] hover:bg-[#1E293B] cursor-pointer"
                          >
                            Pay {formatInr(balance)}
                          </button>
                        ) : (
                          <span className="text-xs text-[#64748B]">Settled</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>

        {/* Deposits & Payment Receipts */}
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <section className="rounded-2xl border border-[#E5E0D8] bg-white p-6">
            <div className="flex items-center gap-2">
              <ShieldCheck className="h-5 w-5 text-[#B87D2B]" />
              <h2 className="font-display text-2xl font-bold text-[#0B1220]">
                Security Deposit Escrow
              </h2>
            </div>
            <div className="mt-4 space-y-3">
              {deposits.map((d) => (
                <div
                  key={d.id}
                  className="rounded-xl border border-[#F1EDE5] bg-[#FAF8F4] p-4 space-y-2"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-[#0B1220]">
                      {d.property_title} · Unit {d.unit_number}
                    </span>
                    <StatusBadge status={d.status} />
                  </div>
                  <div className="grid grid-cols-3 gap-2 text-xs">
                    <div>
                      <span className="text-[#64748B]">Held</span>
                      <div className="font-bold tabular-nums">{formatInr(d.held_amount)}</div>
                    </div>
                    <div>
                      <span className="text-[#64748B]">Deducted</span>
                      <div className="font-bold tabular-nums">{formatInr(d.deducted_amount)}</div>
                    </div>
                    <div>
                      <span className="text-[#64748B]">Refunded</span>
                      <div className="font-bold tabular-nums">{formatInr(d.refunded_amount)}</div>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </section>

          <section className="rounded-2xl border border-[#E5E0D8] bg-white p-6">
            <div className="flex items-center gap-2">
              <Receipt className="h-5 w-5 text-[#B87D2B]" />
              <h2 className="font-display text-2xl font-bold text-[#0B1220]">Payment Receipts</h2>
            </div>
            <div className="mt-4 space-y-3">
              {payments.map((p) => (
                <div
                  key={p.id}
                  className="flex items-center justify-between rounded-xl border border-[#F1EDE5] bg-[#FAF8F4] p-4"
                >
                  <div>
                    <div className="font-semibold text-[#0B1220] tabular-nums">
                      {formatInr(p.amount)} · {p.property_title}
                    </div>
                    <div className="text-xs text-[#64748B]">
                      Ref: {p.provider_reference} · {formatDate(p.paid_at || p.created_at)}
                    </div>
                  </div>
                  <StatusBadge status={p.status} />
                </div>
              ))}
            </div>
          </section>
        </div>
      </div>
    </PortalGuard>
  );
}
