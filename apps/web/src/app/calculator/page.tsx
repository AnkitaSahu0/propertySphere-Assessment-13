'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { Calculator, CheckCircle2, TrendingUp } from 'lucide-react';
import { formatInr } from '@/lib/format';

export default function CalculatorPage() {
  const [mode, setMode] = useState<'owner' | 'tenant'>('owner');

  // Owner yield & valuation inputs
  const [propertyValue, setPropertyValue] = useState(46000000);
  const [monthlyRent, setMonthlyRent] = useState(156000);
  const [opexRatio, setOpexRatio] = useState(18);
  const [capRate, setCapRate] = useState(6.5);

  // Tenant affordability inputs
  const [monthlyIncome, setMonthlyIncome] = useState(280000);
  const [targetRent, setTargetRent] = useState(88000);
  const [depositMonths, setDepositMonths] = useState(3);
  const [leaseMonths, setLeaseMonths] = useState(12);

  // Owner math
  const annualGross = monthlyRent * 12;
  const annualOpex = annualGross * (opexRatio / 100);
  const annualNoi = Math.max(0, annualGross - annualOpex);
  const grossYield = propertyValue > 0 ? (annualGross / propertyValue) * 100 : 0;
  const netYield = propertyValue > 0 ? (annualNoi / propertyValue) * 100 : 0;
  const incomeCapVal = capRate > 0 ? annualNoi / (capRate / 100) : 0;
  const grmVal = annualGross * 16;
  const blendedVal = incomeCapVal * 0.6 + grmVal * 0.4;

  // Tenant math
  const rentToIncome = monthlyIncome > 0 ? (targetRent / monthlyIncome) * 100 : 0;
  const securityDeposit = targetRent * depositMonths;
  const moveInOutlay = targetRent + securityDeposit;
  const totalContract = targetRent * leaseMonths;
  const underwritingTier =
    rentToIncome <= 30 ? 'Strong Approval Margin' : rentToIncome <= 40 ? 'Standard Review' : 'High Burden Ratio';

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8 space-y-8">
      <div className="flex flex-col justify-between gap-4 border-b border-[#E5E0D8] pb-6 sm:flex-row sm:items-end">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[#B87D2B]">
            Financial Planning
          </p>
          <h1 className="font-display mt-1 text-3xl font-bold text-[#0B1220] sm:text-4xl">
            Rental Yield &amp; Lease Affordability Studio
          </h1>
        </div>
        <div className="inline-flex rounded-xl border border-[#E5E0D8] bg-white p-1">
          <button
            type="button"
            onClick={() => setMode('owner')}
            className={`rounded-lg px-4 py-2 text-xs font-semibold transition-colors cursor-pointer ${
              mode === 'owner' ? 'bg-[#0B1220] text-[#D49B42]' : 'text-[#475569]'
            }`}
          >
            Owner Yield &amp; Valuation
          </button>
          <button
            type="button"
            onClick={() => setMode('tenant')}
            className={`rounded-lg px-4 py-2 text-xs font-semibold transition-colors cursor-pointer ${
              mode === 'tenant' ? 'bg-[#0B1220] text-[#D49B42]' : 'text-[#475569]'
            }`}
          >
            Tenant Move-In Planner
          </button>
        </div>
      </div>

      {mode === 'owner' ? (
        <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
          <div className="lg:col-span-6 rounded-2xl border border-[#E5E0D8] bg-white p-6 space-y-5 shadow-xs">
            <div className="flex items-center gap-2">
              <Calculator className="h-5 w-5 text-[#B87D2B]" />
              <h2 className="font-display text-2xl font-bold text-[#0B1220]">Asset Assumptions</h2>
            </div>

            <div>
              <div className="flex justify-between text-xs font-semibold text-[#334155]">
                <span>Asset Valuation Basis</span>
                <span className="tabular-nums">{formatInr(propertyValue)}</span>
              </div>
              <input
                type="range"
                min={10000000}
                max={150000000}
                step={1000000}
                value={propertyValue}
                onChange={(e) => setPropertyValue(Number(e.target.value))}
                className="mt-2 w-full accent-[#B87D2B]"
              />
            </div>

            <div>
              <div className="flex justify-between text-xs font-semibold text-[#334155]">
                <span>Combined Monthly Occupied Rent</span>
                <span className="tabular-nums">{formatInr(monthlyRent)}</span>
              </div>
              <input
                type="range"
                min={25000}
                max={600000}
                step={5000}
                value={monthlyRent}
                onChange={(e) => setMonthlyRent(Number(e.target.value))}
                className="mt-2 w-full accent-[#B87D2B]"
              />
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-[#334155]">
                  Operating Expense Ratio (%)
                </label>
                <input
                  type="number"
                  min={0}
                  max={60}
                  value={opexRatio}
                  onChange={(e) => setOpexRatio(Number(e.target.value))}
                  className="mt-1.5 w-full rounded-lg border border-[#E5E0D8] bg-[#FAF8F4] px-3 py-2 text-sm tabular-nums"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#334155]">
                  Target Cap Rate (%)
                </label>
                <input
                  type="number"
                  min={2}
                  max={15}
                  step={0.25}
                  value={capRate}
                  onChange={(e) => setCapRate(Number(e.target.value))}
                  className="mt-1.5 w-full rounded-lg border border-[#E5E0D8] bg-[#FAF8F4] px-3 py-2 text-sm tabular-nums"
                />
              </div>
            </div>
          </div>

          <div className="lg:col-span-6 rounded-2xl border border-[#E5E0D8] bg-[#0B1220] p-6 text-white space-y-6">
            <div className="flex items-center gap-2">
              <TrendingUp className="h-5 w-5 text-[#D49B42]" />
              <h2 className="font-display text-2xl font-bold">Projected Return &amp; Valuation</h2>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div className="rounded-xl border border-[#1E293B] bg-[#141E30] p-4">
                <div className="text-xs text-[#94A3B8]">Gross Rental Yield</div>
                <div className="mt-1 text-3xl font-bold text-[#D49B42] tabular-nums">
                  {grossYield.toFixed(2)}%
                </div>
              </div>
              <div className="rounded-xl border border-[#1E293B] bg-[#141E30] p-4">
                <div className="text-xs text-[#94A3B8]">Net Yield (After OpEx)</div>
                <div className="mt-1 text-3xl font-bold text-emerald-400 tabular-nums">
                  {netYield.toFixed(2)}%
                </div>
              </div>
            </div>

            <div className="rounded-xl border border-[#1E293B] bg-[#141E30] p-4">
              <div className="text-xs text-[#94A3B8]">Blended Valuation Indicator (60% Cap / 40% GRM)</div>
              <div className="mt-1 text-3xl font-bold tabular-nums">{formatInr(blendedVal)}</div>
              <div className="mt-2 flex flex-wrap gap-6 text-xs text-[#CBD5E1] tabular-nums">
                <span>Annual Gross: {formatInr(annualGross)}</span>
                <span>Est. NOI: {formatInr(annualNoi)}</span>
              </div>
            </div>

            <Link
              href="/analytics"
              className="inline-block rounded-xl bg-[#D49B42] px-5 py-2.5 text-xs font-bold text-[#0B1220] hover:bg-[#E2AD58]"
            >
              Open Live Portfolio Analytics
            </Link>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
          <div className="lg:col-span-6 rounded-2xl border border-[#E5E0D8] bg-white p-6 space-y-5 shadow-xs">
            <h2 className="font-display text-2xl font-bold text-[#0B1220]">Lease Budget Inputs</h2>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-semibold text-[#334155]">
                  Net Monthly Household Income (₹)
                </label>
                <input
                  type="number"
                  min={0}
                  value={monthlyIncome}
                  onChange={(e) => setMonthlyIncome(Number(e.target.value))}
                  className="mt-1.5 w-full rounded-lg border border-[#E5E0D8] bg-[#FAF8F4] px-3 py-2 text-sm tabular-nums"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#334155]">
                  Target Monthly Rent (₹)
                </label>
                <input
                  type="number"
                  min={0}
                  value={targetRent}
                  onChange={(e) => setTargetRent(Number(e.target.value))}
                  className="mt-1.5 w-full rounded-lg border border-[#E5E0D8] bg-[#FAF8F4] px-3 py-2 text-sm tabular-nums"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#334155]">
                  Security Deposit (Months)
                </label>
                <input
                  type="number"
                  min={1}
                  max={10}
                  value={depositMonths}
                  onChange={(e) => setDepositMonths(Number(e.target.value))}
                  className="mt-1.5 w-full rounded-lg border border-[#E5E0D8] bg-[#FAF8F4] px-3 py-2 text-sm tabular-nums"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#334155]">
                  Lease Term (Months)
                </label>
                <input
                  type="number"
                  min={1}
                  max={36}
                  value={leaseMonths}
                  onChange={(e) => setLeaseMonths(Number(e.target.value))}
                  className="mt-1.5 w-full rounded-lg border border-[#E5E0D8] bg-[#FAF8F4] px-3 py-2 text-sm tabular-nums"
                />
              </div>
            </div>
          </div>

          <div className="lg:col-span-6 rounded-2xl border border-[#E5E0D8] bg-[#0B1220] p-6 text-white space-y-5">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-2xl font-bold">Underwriting &amp; Move-In Summary</h2>
              <span className="inline-flex items-center gap-1 rounded-full bg-[#141E30] border border-[#D49B42]/40 px-3 py-1 text-xs font-semibold text-[#D49B42]">
                <CheckCircle2 className="h-3.5 w-3.5" /> {underwritingTier}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div className="rounded-xl border border-[#1E293B] bg-[#141E30] p-4">
                <div className="text-xs text-[#94A3B8]">Rent-to-Income Ratio</div>
                <div className="mt-1 text-3xl font-bold text-[#D49B42] tabular-nums">
                  {rentToIncome.toFixed(1)}%
                </div>
              </div>
              <div className="rounded-xl border border-[#1E293B] bg-[#141E30] p-4">
                <div className="text-xs text-[#94A3B8]">Total Move-In Outlay</div>
                <div className="mt-1 text-2xl font-bold tabular-nums">{formatInr(moveInOutlay)}</div>
              </div>
            </div>

            <div className="rounded-xl border border-[#1E293B] bg-[#141E30] p-4 flex justify-between text-xs">
              <div>
                <span className="text-[#94A3B8]">Escrow Deposit</span>
                <div className="mt-1 text-base font-bold tabular-nums">{formatInr(securityDeposit)}</div>
              </div>
              <div className="text-right">
                <span className="text-[#94A3B8]">Total {leaseMonths}-Month Lease Value</span>
                <div className="mt-1 text-base font-bold tabular-nums">{formatInr(totalContract)}</div>
              </div>
            </div>

            <Link
              href={`/listings?maxRent=${targetRent}`}
              className="inline-block rounded-xl bg-[#D49B42] px-5 py-2.5 text-xs font-bold text-[#0B1220] hover:bg-[#E2AD58]"
            >
              Find Residences Under {formatInr(targetRent)}/mo
            </Link>
          </div>
        </div>
      )}
    </div>
  );
}
