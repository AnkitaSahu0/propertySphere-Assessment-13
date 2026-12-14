'use client';

import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CalendarCheck2, MessageSquare } from 'lucide-react';
import { apiFetch, ApiClientError } from '@/lib/api';
import { formatDate } from '@/lib/format';
import { PortalGuard } from '@/components/PortalGuard';
import { StatusBadge } from '@/components/StatusBadge';

interface InquiryRow {
  id: string;
  prospect_name: string;
  prospect_email: string;
  message: string;
  headline: string;
  property_title: string;
  unit_number: string;
  status: string;
  created_at: string;
}

interface VisitRow {
  id: string;
  property_title: string;
  neighborhood: string;
  unit_number: string;
  prospect_name: string;
  prospect_email: string;
  scheduled_at: string;
  status: string;
  feedback: string | null;
}

export default function BrokerCrmPage() {
  const qc = useQueryClient();
  const [notice, setNotice] = useState<string | null>(null);

  const { data: inquiries = [] } = useQuery({
    queryKey: ['broker-inquiries'],
    queryFn: () => apiFetch<InquiryRow[]>('/inquiries'),
  });

  const { data: visits = [] } = useQuery({
    queryKey: ['broker-visits'],
    queryFn: () => apiFetch<VisitRow[]>('/visits'),
  });

  const updateInquiryMut = useMutation({
    mutationFn: ({ id, status }: { id: string; status: string }) =>
      apiFetch(`/inquiries/${id}`, { method: 'PATCH', body: JSON.stringify({ status }) }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['broker-inquiries'] });
      setNotice('Inquiry stage updated.');
    },
    onError: (err) => setNotice(err instanceof ApiClientError ? err.message : 'Update failed'),
  });

  const updateVisitMut = useMutation({
    mutationFn: ({ id, status }: { id: string; status: string }) =>
      apiFetch(`/visits/${id}`, { method: 'PATCH', body: JSON.stringify({ status }) }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['broker-visits'] });
      setNotice('Site visit status updated.');
    },
    onError: (err) => setNotice(err instanceof ApiClientError ? err.message : 'Update failed'),
  });

  return (
    <PortalGuard allowedRoles={['broker', 'owner', 'admin']}>
      <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8 space-y-10">
        <div className="border-b border-[#E5E0D8] pb-6">
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[#B87D2B]">
            Leasing Pipeline
          </p>
          <h1 className="font-display mt-1 text-3xl font-bold text-[#0B1220] sm:text-4xl">
            Broker CRM &amp; Site Visit Desk
          </h1>
        </div>

        {notice && (
          <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-900">
            {notice}
          </div>
        )}

        {/* Inquiries Pipeline */}
        <section>
          <div className="flex items-center gap-2">
            <MessageSquare className="h-5 w-5 text-[#B87D2B]" />
            <h2 className="font-display text-2xl font-bold text-[#0B1220]">
              Prospect Inquiries ({inquiries.length})
            </h2>
          </div>

          <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-2">
            {inquiries.map((inq) => (
              <div
                key={inq.id}
                className="rounded-2xl border border-[#E5E0D8] bg-white p-5 shadow-xs space-y-3"
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="font-bold text-[#0B1220]">{inq.prospect_name}</div>
                    <div className="text-xs text-[#64748B]">{inq.prospect_email}</div>
                  </div>
                  <StatusBadge status={inq.status} />
                </div>
                <div className="text-xs font-semibold text-[#B87D2B]">
                  {inq.property_title} · Unit {inq.unit_number}
                </div>
                <p className="text-sm text-[#475569]">{inq.message}</p>
                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#F1EDE5] pt-3">
                  <span className="text-xs text-[#64748B]">{formatDate(inq.created_at)}</span>
                  <div className="flex flex-wrap gap-1.5">
                    {['contacted', 'visit_scheduled', 'converted', 'closed'].map((st) => (
                      <button
                        key={st}
                        type="button"
                        onClick={() => updateInquiryMut.mutate({ id: inq.id, status: st })}
                        className="rounded-lg border border-[#E5E0D8] bg-[#FAF8F4] px-2.5 py-1 text-xs font-semibold text-[#334155] hover:border-[#B87D2B] capitalize cursor-pointer"
                      >
                        {st.replace('_', ' ')}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* Site Visits Queue */}
        <section>
          <div className="flex items-center gap-2">
            <CalendarCheck2 className="h-5 w-5 text-[#B87D2B]" />
            <h2 className="font-display text-2xl font-bold text-[#0B1220]">
              Scheduled Site Visits ({visits.length})
            </h2>
          </div>

          <div className="mt-4 overflow-x-auto rounded-2xl border border-[#E5E0D8] bg-white">
            <table className="min-w-full divide-y divide-[#F1EDE5] text-sm">
              <thead className="bg-[#FAF8F4] text-left text-xs font-semibold uppercase tracking-wider text-[#64748B]">
                <tr>
                  <th className="px-4 py-3">Prospect</th>
                  <th className="px-4 py-3">Residence &amp; Unit</th>
                  <th className="px-4 py-3">Scheduled Date</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Update</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F1EDE5]">
                {visits.map((v) => (
                  <tr key={v.id}>
                    <td className="px-4 py-3">
                      <div className="font-semibold text-[#0B1220]">{v.prospect_name}</div>
                      <div className="text-xs text-[#64748B]">{v.prospect_email}</div>
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-medium text-[#0B1220]">{v.property_title}</div>
                      <div className="text-xs text-[#64748B]">Unit {v.unit_number}</div>
                    </td>
                    <td className="px-4 py-3 text-xs tabular-nums">
                      {new Date(v.scheduled_at).toLocaleString('en-IN')}
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge status={v.status} />
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex gap-1.5">
                        {['confirmed', 'completed', 'no_show', 'cancelled'].map((st) => (
                          <button
                            key={st}
                            type="button"
                            onClick={() => updateVisitMut.mutate({ id: v.id, status: st })}
                            className="rounded-lg border border-[#E5E0D8] px-2.5 py-1 text-xs font-semibold text-[#334155] hover:bg-[#FAF8F4] capitalize cursor-pointer"
                          >
                            {st.replace('_', ' ')}
                          </button>
                        ))}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </PortalGuard>
  );
}
