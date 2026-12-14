'use client';

import React from 'react';
import { useQuery } from '@tanstack/react-query';
import { BarChart3, TrendingUp } from 'lucide-react';
import { apiFetch } from '@/lib/api';
import { formatInr } from '@/lib/format';
import { PortalGuard } from '@/components/PortalGuard';

interface PortfolioAnalyticsEnvelope {
  engine: string;
  result: {
    property_count: number;
    total_units: number;
    occupied_units: number;
    vacant_units: number;
    physical_occupancy_pct: number;
    economic_occupancy_pct: number;
    monthly_potential_rent: number;
    monthly_occupied_rent: number;
    annualized_gross_rent: number;
    gross_rental_yield_pct: number;
    net_rental_yield_pct: number;
    total_maintenance_cost: number;
    maintenance_to_rent_ratio_pct: number;
    maintenance_by_category: Record<string, number>;
    arrears: {
      current_due: number;
      days_1_to_30: number;
      days_31_to_60: number;
      days_60_plus: number;
      total_arrears: number;
      arrears_ratio_pct: number;
    };
    valuation: {
      income_cap_valuation: number;
      grm_valuation: number;
      blended_valuation: number;
      valuation_low: number;
      valuation_high: number;
      estimated_annual_noi: number;
      assumptions: Record<string, string>;
    };
  };
}

export default function AnalyticsPage() {
  const { data, isLoading } = useQuery({
    queryKey: ['portfolio-analytics'],
    queryFn: () => apiFetch<PortfolioAnalyticsEnvelope>('/analytics/portfolio'),
  });

  const stats = data?.result;

  return (
    <PortalGuard allowedRoles={['owner', 'broker', 'admin']}>
      <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8 space-y-8">
        <div className="border-b border-[#E5E0D8] pb-6">
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[#B87D2B]">
            Portfolio Intelligence
          </p>
          <h1 className="font-display mt-1 text-3xl font-bold text-[#0B1220] sm:text-4xl">
            Occupancy, Yield, Arrears &amp; Valuation Indicators
          </h1>
        </div>

        {isLoading || !stats ? (
          <div className="h-64 animate-pulse rounded-2xl border border-[#E5E0D8] bg-white" />
        ) : (
          <>
            {/* KPI Band */}
            <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
              <div className="rounded-2xl border border-[#E5E0D8] bg-[#0B1220] p-6 text-white">
                <div className="text-xs uppercase tracking-wider text-[#D49B42]">
                  Physical Occupancy
                </div>
                <div className="mt-2 text-3xl font-bold tabular-nums">
                  {stats.physical_occupancy_pct}%
                </div>
                <p className="mt-1 text-xs text-[#94A3B8]">
                  {stats.occupied_units} occupied / {stats.total_units} units
                </p>
              </div>
              <div className="rounded-2xl border border-[#E5E0D8] bg-white p-6">
                <div className="text-xs font-semibold uppercase tracking-wider text-[#64748B]">
                  Gross / Net Rental Yield
                </div>
                <div className="mt-2 text-3xl font-bold text-[#0B1220] tabular-nums">
                  {stats.gross_rental_yield_pct}%{' '}
                  <span className="text-base font-medium text-[#0F6B4E]">
                    ({stats.net_rental_yield_pct}% net)
                  </span>
                </div>
                <p className="mt-1 text-xs text-[#64748B]">
                  Annualized rent: {formatInr(stats.annualized_gross_rent)}
                </p>
              </div>
              <div className="rounded-2xl border border-[#E5E0D8] bg-white p-6">
                <div className="text-xs font-semibold uppercase tracking-wider text-[#64748B]">
                  Total Rent Arrears
                </div>
                <div className="mt-2 text-3xl font-bold text-red-700 tabular-nums">
                  {formatInr(stats.arrears.total_arrears)}
                </div>
                <p className="mt-1 text-xs text-[#64748B]">
                  {stats.arrears.arrears_ratio_pct}% of billed obligations
                </p>
              </div>
              <div className="rounded-2xl border border-[#E5E0D8] bg-white p-6">
                <div className="text-xs font-semibold uppercase tracking-wider text-[#64748B]">
                  Maintenance Spend
                </div>
                <div className="mt-2 text-3xl font-bold text-[#0B1220] tabular-nums">
                  {formatInr(stats.total_maintenance_cost)}
                </div>
                <p className="mt-1 text-xs text-[#64748B]">
                  {stats.maintenance_to_rent_ratio_pct}% of annualized rent
                </p>
              </div>
            </div>

            {/* Valuation & Arrears Breakdown */}
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
              <div className="rounded-2xl border border-[#E5E0D8] bg-white p-6 space-y-4">
                <div className="flex items-center gap-2">
                  <TrendingUp className="h-5 w-5 text-[#B87D2B]" />
                  <h2 className="font-display text-2xl font-bold text-[#0B1220]">
                    Estimated Valuation Band
                  </h2>
                </div>
                <div className="rounded-xl bg-[#FAF8F4] p-4">
                  <div className="text-xs text-[#64748B]">Blended Valuation Indicator</div>
                  <div className="text-3xl font-bold text-[#0B1220] tabular-nums">
                    {formatInr(stats.valuation.blended_valuation)}
                  </div>
                  <div className="mt-1 text-xs text-[#475569] tabular-nums">
                    Sensitivity Band: {formatInr(stats.valuation.valuation_low)} —{' '}
                    {formatInr(stats.valuation.valuation_high)}
                  </div>
                </div>
                <div className="grid grid-cols-3 gap-3 text-xs">
                  <div>
                    <div className="text-[#64748B]">Income Cap</div>
                    <div className="font-bold tabular-nums">
                      {formatInr(stats.valuation.income_cap_valuation)}
                    </div>
                  </div>
                  <div>
                    <div className="text-[#64748B]">GRM Basis</div>
                    <div className="font-bold tabular-nums">
                      {formatInr(stats.valuation.grm_valuation)}
                    </div>
                  </div>
                  <div>
                    <div className="text-[#64748B]">Est. Annual NOI</div>
                    <div className="font-bold tabular-nums text-emerald-700">
                      {formatInr(stats.valuation.estimated_annual_noi)}
                    </div>
                  </div>
                </div>
                <div className="border-t border-[#F1EDE5] pt-3">
                  <div className="text-xs font-semibold uppercase tracking-wider text-[#64748B]">
                    Model Assumptions
                  </div>
                  <ul className="mt-2 space-y-1 text-xs text-[#475569]">
                    {Object.entries(stats.valuation.assumptions).map(([k, v]) => (
                      <li key={k}>
                        <strong className="capitalize">{k.replace('_', ' ')}:</strong> {v}
                      </li>
                    ))}
                  </ul>
                </div>
              </div>

              <div className="rounded-2xl border border-[#E5E0D8] bg-white p-6 space-y-4">
                <div className="flex items-center gap-2">
                  <BarChart3 className="h-5 w-5 text-[#B87D2B]" />
                  <h2 className="font-display text-2xl font-bold text-[#0B1220]">
                    Arrears Aging &amp; Maintenance Split
                  </h2>
                </div>
                <div className="grid grid-cols-2 gap-3 text-xs">
                  <div className="rounded-xl bg-[#FAF8F4] p-3">
                    <div className="text-[#64748B]">Current Due</div>
                    <div className="mt-1 text-lg font-bold tabular-nums">
                      {formatInr(stats.arrears.current_due)}
                    </div>
                  </div>
                  <div className="rounded-xl bg-amber-50 p-3">
                    <div className="text-amber-900">1–30 Days Overdue</div>
                    <div className="mt-1 text-lg font-bold text-amber-900 tabular-nums">
                      {formatInr(stats.arrears.days_1_to_30)}
                    </div>
                  </div>
                  <div className="rounded-xl bg-orange-50 p-3">
                    <div className="text-orange-900">31–60 Days Overdue</div>
                    <div className="mt-1 text-lg font-bold text-orange-900 tabular-nums">
                      {formatInr(stats.arrears.days_31_to_60)}
                    </div>
                  </div>
                  <div className="rounded-xl bg-red-50 p-3">
                    <div className="text-red-900">60+ Days Overdue</div>
                    <div className="mt-1 text-lg font-bold text-red-900 tabular-nums">
                      {formatInr(stats.arrears.days_60_plus)}
                    </div>
                  </div>
                </div>
                <div className="border-t border-[#F1EDE5] pt-3">
                  <div className="text-xs font-semibold uppercase tracking-wider text-[#64748B]">
                    Maintenance Cost by Trade
                  </div>
                  <div className="mt-2 space-y-1.5 text-xs">
                    {Object.entries(stats.maintenance_by_category).map(([cat, amt]) => (
                      <div key={cat} className="flex justify-between">
                        <span className="capitalize text-[#334155]">{cat}</span>
                        <span className="font-bold tabular-nums">{formatInr(amt)}</span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          </>
        )}
      </div>
    </PortalGuard>
  );
}
