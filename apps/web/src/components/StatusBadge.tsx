import React from 'react';

const TONE_MAP: Record<string, string> = {
  active: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  occupied: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  approved: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  paid: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  succeeded: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  resolved: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  completed: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  signed: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  held: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  vacant: 'bg-amber-50 text-amber-800 border-amber-200',
  pending_signature: 'bg-amber-50 text-amber-800 border-amber-200',
  under_review: 'bg-amber-50 text-amber-800 border-amber-200',
  submitted: 'bg-sky-50 text-sky-800 border-sky-200',
  confirmed: 'bg-sky-50 text-sky-800 border-sky-200',
  in_progress: 'bg-sky-50 text-sky-800 border-sky-200',
  due: 'bg-amber-50 text-amber-800 border-amber-200',
  overdue: 'bg-red-50 text-red-800 border-red-200',
  urgent: 'bg-red-50 text-red-800 border-red-200',
  high: 'bg-orange-50 text-orange-800 border-orange-200',
  failed: 'bg-red-50 text-red-800 border-red-200',
  rejected: 'bg-red-50 text-red-800 border-red-200',
  terminated: 'bg-slate-100 text-slate-700 border-slate-300',
};

export function StatusBadge({ status }: { status: string }) {
  const cls = TONE_MAP[status] || 'bg-slate-100 text-slate-700 border-slate-200';
  return (
    <span
      className={`inline-flex items-center whitespace-nowrap px-2.5 py-0.5 rounded-full text-xs font-semibold tracking-wide border capitalize ${cls}`}
    >
      {status.replace(/_/g, ' ')}
    </span>
  );
}
