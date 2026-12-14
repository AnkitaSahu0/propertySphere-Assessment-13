'use client';

import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus, Wrench } from 'lucide-react';
import { apiFetch, ApiClientError } from '@/lib/api';
import { formatDate, formatInr } from '@/lib/format';
import { useAuth } from '@/providers/AppProviders';
import { PortalGuard } from '@/components/PortalGuard';
import { StatusBadge } from '@/components/StatusBadge';

interface MaintenanceRow {
  id: string;
  property_title: string;
  unit_number: string;
  category: string;
  priority: string;
  title: string;
  description: string;
  status: string;
  estimated_cost: string;
  actual_cost: string;
  reported_by_name: string;
  assigned_to_name: string | null;
  created_at: string;
}

interface LeaseRow {
  unit_id: string;
  property_title: string;
  unit_number: string;
  status: string;
}

export default function MaintenancePage() {
  const { user } = useAuth();
  const qc = useQueryClient();
  const [showNew, setShowNew] = useState(false);
  const [banner, setBanner] = useState<{ tone: 'ok' | 'err'; text: string } | null>(null);

  const [unitId, setUnitId] = useState('');
  const [category, setCategory] = useState('plumbing');
  const [priority, setPriority] = useState('medium');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');

  const { data: tickets = [], isLoading } = useQuery({
    queryKey: ['maintenance-tickets'],
    queryFn: () => apiFetch<MaintenanceRow[]>('/maintenance'),
  });

  const { data: leases = [] } = useQuery({
    queryKey: ['maintenance-leases'],
    queryFn: () => apiFetch<LeaseRow[]>('/leases'),
  });

  const activeLeases = leases.filter((l) => l.status === 'active');

  const createMut = useMutation({
    mutationFn: () =>
      apiFetch('/maintenance', {
        method: 'POST',
        body: JSON.stringify({
          unitId: unitId || activeLeases[0]?.unit_id,
          category,
          priority,
          title,
          description,
        }),
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['maintenance-tickets'] });
      setShowNew(false);
      setTitle('');
      setDescription('');
      setBanner({ tone: 'ok', text: 'Work order submitted and routed to facility management.' });
    },
    onError: (err) =>
      setBanner({ tone: 'err', text: err instanceof ApiClientError ? err.message : 'Unable to submit' }),
  });

  const updateStatusMut = useMutation({
    mutationFn: ({ id, status, actualCost }: { id: string; status: string; actualCost?: number }) =>
      apiFetch(`/maintenance/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status, ...(actualCost !== undefined ? { actualCost } : {}) }),
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['maintenance-tickets'] });
      setBanner({ tone: 'ok', text: 'Work order updated.' });
    },
    onError: (err) =>
      setBanner({ tone: 'err', text: err instanceof ApiClientError ? err.message : 'Update failed' }),
  });

  const canManage =
    user?.role === 'facility_manager' || user?.role === 'owner' || user?.role === 'admin';

  return (
    <PortalGuard allowedRoles={['owner', 'active_tenant', 'facility_manager', 'admin']}>
      <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8 space-y-6">
        <div className="flex flex-col justify-between gap-4 border-b border-[#E5E0D8] pb-6 sm:flex-row sm:items-end">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[#B87D2B]">
              Facility Care
            </p>
            <h1 className="font-display mt-1 text-3xl font-bold text-[#0B1220] sm:text-4xl">
              Maintenance &amp; Work Order Desk
            </h1>
          </div>
          {activeLeases.length > 0 && (
            <button
              type="button"
              onClick={() => setShowNew((s) => !s)}
              className="inline-flex items-center gap-2 rounded-xl bg-[#0B1220] px-4 py-2.5 text-sm font-semibold text-white cursor-pointer"
            >
              <Plus className="h-4 w-4 text-[#D49B42]" /> Log Maintenance Request
            </button>
          )}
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

        {showNew && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              createMut.mutate();
            }}
            className="rounded-2xl border border-[#E5E0D8] bg-white p-6 space-y-4 shadow-sm"
          >
            <h2 className="font-display text-2xl font-bold text-[#0B1220]">New Work Order</h2>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <select
                value={unitId || activeLeases[0]?.unit_id || ''}
                onChange={(e) => setUnitId(e.target.value)}
                className="rounded-lg border border-[#E5E0D8] px-3 py-2 text-sm"
              >
                {activeLeases.map((l) => (
                  <option key={l.unit_id} value={l.unit_id}>
                    {l.property_title} — Unit {l.unit_number}
                  </option>
                ))}
              </select>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="rounded-lg border border-[#E5E0D8] px-3 py-2 text-sm"
              >
                <option value="plumbing">Plumbing</option>
                <option value="electrical">Electrical</option>
                <option value="hvac">HVAC &amp; Cooling</option>
                <option value="appliance">Appliance</option>
                <option value="structural">Structural</option>
                <option value="security">Security</option>
              </select>
              <select
                value={priority}
                onChange={(e) => setPriority(e.target.value)}
                className="rounded-lg border border-[#E5E0D8] px-3 py-2 text-sm"
              >
                <option value="low">Low Priority</option>
                <option value="medium">Medium Priority</option>
                <option value="high">High Priority</option>
                <option value="urgent">Urgent SLA</option>
              </select>
            </div>
            <input
              type="text"
              required
              minLength={4}
              placeholder="Issue headline"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="w-full rounded-lg border border-[#E5E0D8] px-3 py-2 text-sm"
            />
            <textarea
              rows={3}
              required
              minLength={10}
              placeholder="Describe symptoms, location inside unit, and best access window..."
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full rounded-lg border border-[#E5E0D8] px-3 py-2 text-sm"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowNew(false)}
                className="rounded-lg border border-[#E5E0D8] px-4 py-2 text-sm font-semibold"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={createMut.isPending}
                className="rounded-lg bg-[#0B1220] px-5 py-2 text-sm font-semibold text-white"
              >
                Submit Request
              </button>
            </div>
          </form>
        )}

        {isLoading ? (
          <div className="h-44 animate-pulse rounded-2xl border border-[#E5E0D8] bg-white" />
        ) : (
          <div className="space-y-4">
            {tickets.map((t) => (
              <div
                key={t.id}
                className="rounded-2xl border border-[#E5E0D8] bg-white p-6 shadow-xs space-y-3"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <Wrench className="h-4 w-4 text-[#B87D2B]" />
                      <h3 className="font-display text-xl font-bold text-[#0B1220]">{t.title}</h3>
                    </div>
                    <p className="text-xs text-[#64748B]">
                      {t.property_title} · Unit {t.unit_number} · Category:{' '}
                      <strong className="capitalize">{t.category}</strong> · Reported by{' '}
                      {t.reported_by_name}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <StatusBadge status={t.priority} />
                    <StatusBadge status={t.status} />
                  </div>
                </div>
                <p className="text-sm text-[#475569]">{t.description}</p>
                <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#F1EDE5] pt-3 text-xs">
                  <div className="flex gap-4 text-[#64748B]">
                    <span>Logged {formatDate(t.created_at)}</span>
                    <span className="tabular-nums">Est: {formatInr(t.estimated_cost)}</span>
                    <span className="tabular-nums font-semibold text-[#0B1220]">
                      Actual: {formatInr(t.actual_cost)}
                    </span>
                  </div>
                  {canManage && (
                    <div className="flex flex-wrap gap-1.5">
                      {['triaged', 'in_progress', 'awaiting_parts', 'resolved', 'closed'].map((st) => (
                        <button
                          key={st}
                          type="button"
                          onClick={() =>
                            updateStatusMut.mutate({
                              id: t.id,
                              status: st,
                              ...(st === 'resolved' && Number(t.actual_cost) === 0
                                ? { actualCost: Number(t.estimated_cost) || 1500 }
                                : {}),
                            })
                          }
                          className="rounded-lg border border-[#E5E0D8] bg-[#FAF8F4] px-2.5 py-1 text-xs font-semibold text-[#334155] hover:border-[#B87D2B] capitalize cursor-pointer"
                        >
                          {st.replace('_', ' ')}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </PortalGuard>
  );
}
