'use client';

import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Activity, RefreshCw, ShieldCheck, Users } from 'lucide-react';
import { apiFetch, ApiClientError } from '@/lib/api';
import { formatDate, formatRoleLabel } from '@/lib/format';
import { PortalGuard } from '@/components/PortalGuard';
import { StatusBadge } from '@/components/StatusBadge';

interface DiagnosticsResponse {
  checkedAt: string;
  invariants: Record<string, boolean>;
}

interface AdminUserRow {
  id: string;
  email: string;
  full_name: string;
  role: string;
  status: string;
  created_at: string;
}

interface AuditLogRow {
  id: string;
  action: string;
  entity_type: string;
  entity_id: string;
  actor_name: string | null;
  actor_role: string | null;
  created_at: string;
}

export default function AdminOperationsPage() {
  const qc = useQueryClient();
  const [notice, setNotice] = useState<string | null>(null);

  const { data: diag } = useQuery({
    queryKey: ['admin-diagnostics'],
    queryFn: () => apiFetch<DiagnosticsResponse>('/admin/incidents/diagnostics'),
  });

  const { data: users = [] } = useQuery({
    queryKey: ['admin-users'],
    queryFn: () => apiFetch<AdminUserRow[]>('/admin/users'),
  });

  const { data: logs = [] } = useQuery({
    queryKey: ['admin-audit-logs'],
    queryFn: () => apiFetch<AuditLogRow[]>('/admin/audit-logs'),
  });

  const sweepMut = useMutation({
    mutationFn: () => apiFetch('/admin/jobs/overdue-sweep', { method: 'POST' }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['admin-diagnostics'] });
      setNotice('Overdue rent schedule sweep executed cleanly.');
    },
    onError: (err) => setNotice(err instanceof ApiClientError ? err.message : 'Sweep failed'),
  });

  return (
    <PortalGuard allowedRoles={['admin']}>
      <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8 space-y-8">
        <div className="flex flex-col justify-between gap-4 border-b border-[#E5E0D8] pb-6 sm:flex-row sm:items-end">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[#B87D2B]">
              Platform Governance
            </p>
            <h1 className="font-display mt-1 text-3xl font-bold text-[#0B1220] sm:text-4xl">
              Administration, Audit &amp; Integrity Console
            </h1>
          </div>
          <button
            type="button"
            onClick={() => sweepMut.mutate()}
            className="inline-flex items-center gap-2 rounded-xl bg-[#0B1220] px-4 py-2.5 text-sm font-semibold text-[#D49B42] cursor-pointer"
          >
            <RefreshCw className="h-4 w-4" /> Run Overdue Rent Sweep
          </button>
        </div>

        {notice && (
          <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-900">
            {notice}
          </div>
        )}

        {/* Integrity Invariants */}
        {diag && (
          <section className="rounded-2xl border border-[#E5E0D8] bg-[#0B1220] p-6 text-white">
            <div className="flex items-center gap-2">
              <ShieldCheck className="h-5 w-5 text-[#D49B42]" />
              <h2 className="font-display text-2xl font-bold">
                Live Operational Integrity Checks
              </h2>
            </div>
            <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {Object.entries(diag.invariants).map(([k, ok]) => (
                <div key={k} className="rounded-xl border border-[#1E293B] bg-[#141E30] p-4">
                  <div className="text-xs text-[#94A3B8] capitalize">
                    {k.replace(/([A-Z])/g, ' $1')}
                  </div>
                  <div className={`mt-1 text-sm font-bold ${ok ? 'text-emerald-400' : 'text-red-400'}`}>
                    {ok ? 'VERIFIED PASS' : 'ANOMALY DETECTED'}
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Users Directory */}
        <section>
          <div className="flex items-center gap-2">
            <Users className="h-5 w-5 text-[#B87D2B]" />
            <h2 className="font-display text-2xl font-bold text-[#0B1220]">
              Registered Accounts ({users.length})
            </h2>
          </div>
          <div className="mt-4 overflow-x-auto rounded-2xl border border-[#E5E0D8] bg-white">
            <table className="min-w-full divide-y divide-[#F1EDE5] text-sm">
              <thead className="bg-[#FAF8F4] text-left text-xs font-semibold uppercase tracking-wider text-[#64748B]">
                <tr>
                  <th className="px-4 py-3">Name</th>
                  <th className="px-4 py-3">Email</th>
                  <th className="px-4 py-3">Role</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Joined</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F1EDE5]">
                {users.map((u) => (
                  <tr key={u.id}>
                    <td className="px-4 py-3 font-semibold text-[#0B1220]">{u.full_name}</td>
                    <td className="px-4 py-3 text-xs text-[#64748B]">{u.email}</td>
                    <td className="px-4 py-3 text-xs font-medium">{formatRoleLabel(u.role)}</td>
                    <td className="px-4 py-3">
                      <StatusBadge status={u.status} />
                    </td>
                    <td className="px-4 py-3 text-xs text-[#64748B]">{formatDate(u.created_at)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        {/* Audit Trail */}
        <section>
          <div className="flex items-center gap-2">
            <Activity className="h-5 w-5 text-[#B87D2B]" />
            <h2 className="font-display text-2xl font-bold text-[#0B1220]">Recent Audit Activity</h2>
          </div>
          <div className="mt-4 overflow-x-auto rounded-2xl border border-[#E5E0D8] bg-white">
            <table className="min-w-full divide-y divide-[#F1EDE5] text-xs">
              <thead className="bg-[#FAF8F4] text-left font-semibold uppercase tracking-wider text-[#64748B]">
                <tr>
                  <th className="px-4 py-3">Action</th>
                  <th className="px-4 py-3">Entity</th>
                  <th className="px-4 py-3">Actor</th>
                  <th className="px-4 py-3">Timestamp</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F1EDE5]">
                {logs.slice(0, 20).map((l) => (
                  <tr key={l.id}>
                    <td className="px-4 py-2.5 font-semibold text-[#0B1220]">{l.action}</td>
                    <td className="px-4 py-2.5 text-[#475569]">
                      {l.entity_type} · {l.entity_id.slice(0, 8)}
                    </td>
                    <td className="px-4 py-2.5 text-[#475569]">
                      {l.actor_name || 'System'} ({l.actor_role || 'system'})
                    </td>
                    <td className="px-4 py-2.5 text-[#64748B]">
                      {new Date(l.created_at).toLocaleString('en-IN')}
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
