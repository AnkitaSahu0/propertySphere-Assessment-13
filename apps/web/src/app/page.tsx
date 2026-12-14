'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import {
  ArrowRight,
  Building,
  CheckCircle2,
  Compass,
  FileSignature,
  KeyRound,
  Search,
  ShieldCheck,
  Wrench,
} from 'lucide-react';
import { apiFetchWithMeta } from '@/lib/api';
import { ListingCard, ListingSummary } from '@/components/ListingCard';

const LIFECYCLE_STAGES = [
  {
    step: '01',
    title: 'Curated Discovery & Geo-Search',
    desc: 'Filter verified residences by neighborhood, radius, floor area, furnishings, and move-in timeline.',
    icon: Compass,
  },
  {
    step: '02',
    title: 'Guided Tours & Underwriting',
    desc: 'Coordinate broker site visits, submit income-verified applications, and prevent duplicate unit holds.',
    icon: CheckCircle2,
  },
  {
    step: '03',
    title: 'Digital Lease Execution',
    desc: 'Draft terms, collect tenant and owner signatures, and activate non-overlapping leases atomically.',
    icon: FileSignature,
  },
  {
    step: '04',
    title: 'Rent, Deposits & Facility Care',
    desc: 'Track monthly rent schedules, deposit escrow ledgers, and facility work orders through resolution.',
    icon: Wrench,
  },
];

const PORTALS = [
  {
    title: 'Property Owners',
    desc: 'Manage buildings, units, application approvals, lease activations, deposits, and portfolio yield.',
    href: '/owner',
    cta: 'Open Owner Portal',
  },
  {
    title: 'Leasing Brokers',
    desc: 'Qualify prospect inquiries, coordinate site tours, and convert pipeline leads into active leases.',
    href: '/broker',
    cta: 'Open Broker CRM',
  },
  {
    title: 'Tenants & Applicants',
    desc: 'Track applications, tour schedules, active lease agreements, monthly rent payments, and repairs.',
    href: '/tenant',
    cta: 'Open Tenant Hub',
  },
  {
    title: 'Facility Managers',
    desc: 'Triage work orders by urgency, assign technicians, log repair costs, and close unit inspections.',
    href: '/maintenance',
    cta: 'Open Maintenance Desk',
  },
];

export default function HomePage() {
  const router = useRouter();
  const [city, setCity] = useState('');
  const [queryText, setQueryText] = useState('');
  const [maxRent, setMaxRent] = useState('');

  const { data: featuredData, isLoading } = useQuery({
    queryKey: ['featured-listings'],
    queryFn: () => apiFetchWithMeta<ListingSummary[]>('/listings?limit=3', { skipAuth: true }),
  });

  const handleHeroSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const params = new URLSearchParams();
    if (queryText.trim()) params.set('q', queryText.trim());
    if (city.trim()) params.set('city', city.trim());
    if (maxRent.trim()) params.set('maxRent', maxRent.trim());
    router.push(`/listings${params.toString() ? `?${params.toString()}` : ''}`);
  };

  return (
    <div>
      {/* Editorial Dark Hero Band */}
      <section className="relative overflow-hidden bg-[#0B1220] text-[#FAF8F4]">
        <div className="absolute inset-0 opacity-20 bg-[radial-gradient(circle_at_top_right,#D49B42_0%,transparent_50%)]" />
        <div className="relative mx-auto max-w-7xl px-4 py-16 sm:px-6 sm:py-24 lg:px-8">
          <div className="grid grid-cols-1 items-center gap-12 lg:grid-cols-12">
            <div className="lg:col-span-7">
              <div className="inline-flex items-center gap-2 rounded-full border border-[#D49B42]/40 bg-[#141E30] px-3.5 py-1 text-xs font-semibold uppercase tracking-[0.16em] text-[#D49B42]">
                <ShieldCheck className="h-3.5 w-3.5" />
                Verified Properties &amp; Full Lease Governance
              </div>

              <h1 className="font-display mt-6 text-4xl font-bold leading-[1.08] tracking-tight text-white sm:text-5xl lg:text-6xl">
                Architectural Residences.
                <span className="block text-[#D49B42]">Disciplined Rental Operations.</span>
              </h1>

              <p className="mt-6 max-w-2xl text-base leading-relaxed text-[#CBD5E1] sm:text-lg">
                From neighborhood discovery and broker-led tours to conflict-free lease execution,
                automated rent schedules, and facility maintenance — PropertySphere unifies every
                stage of residential and commercial tenancy.
              </p>

              {/* Search Bar */}
              <form
                onSubmit={handleHeroSearch}
                className="mt-8 grid grid-cols-1 gap-3 rounded-2xl border border-[#24324B] bg-[#111B2E] p-3 sm:grid-cols-12"
              >
                <div className="sm:col-span-4 flex items-center gap-2 rounded-xl bg-[#0B1220] px-3.5 py-2.5 border border-[#1E293B]">
                  <Search className="h-4 w-4 text-[#D49B42] shrink-0" />
                  <input
                    type="text"
                    value={queryText}
                    onChange={(e) => setQueryText(e.target.value)}
                    placeholder="Area or building..."
                    className="w-full bg-transparent text-sm text-white placeholder-[#64748B] focus:outline-none"
                  />
                </div>
                <div className="sm:col-span-3">
                  <select
                    aria-label="Select city"
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                    className="w-full rounded-xl border border-[#1E293B] bg-[#0B1220] px-3.5 py-2.5 text-sm text-white focus:border-[#D49B42] focus:outline-none"
                  >
                    <option value="">All Cities</option>
                    <option value="Bengaluru">Bengaluru</option>
                    <option value="Mumbai">Mumbai</option>
                    <option value="Pune">Pune</option>
                  </select>
                </div>
                <div className="sm:col-span-3">
                  <input
                    type="number"
                    min="0"
                    value={maxRent}
                    onChange={(e) => setMaxRent(e.target.value)}
                    placeholder="Max ₹/mo"
                    className="w-full rounded-xl border border-[#1E293B] bg-[#0B1220] px-3.5 py-2.5 text-sm text-white placeholder-[#64748B] focus:border-[#D49B42] focus:outline-none"
                  />
                </div>
                <div className="sm:col-span-2">
                  <button
                    type="submit"
                    className="w-full rounded-xl bg-[#D49B42] px-4 py-2.5 text-sm font-bold text-[#0B1220] hover:bg-[#E2AD58] transition-colors cursor-pointer"
                  >
                    Search
                  </button>
                </div>
              </form>

              <div className="mt-6 flex flex-wrap items-center gap-6 text-xs text-[#94A3B8]">
                <span className="flex items-center gap-1.5">
                  <Building className="h-4 w-4 text-[#D49B42]" /> Single-unit overlap protection
                </span>
                <span className="flex items-center gap-1.5">
                  <KeyRound className="h-4 w-4 text-[#D49B42]" /> Protected lease &amp; inspection vault
                </span>
              </div>
            </div>

            {/* Right Architectural Feature Panel */}
            <div className="lg:col-span-5">
              <div className="overflow-hidden rounded-2xl border border-[#24324B] bg-[#111B2E] shadow-2xl">
                <img
                  src="/images/prop-bandra.jpg"
                  alt="Featured PropertySphere Sky Residence"
                  className="aspect-[16/10] w-full object-cover"
                />
                <div className="grid grid-cols-3 divide-x divide-[#1E293B] border-t border-[#1E293B] p-4 text-center">
                  <div>
                    <div className="text-xl font-bold text-white tabular-nums">4</div>
                    <div className="text-[11px] uppercase tracking-wider text-[#94A3B8]">Flagship Estates</div>
                  </div>
                  <div>
                    <div className="text-xl font-bold text-[#D49B42] tabular-nums">100%</div>
                    <div className="text-[11px] uppercase tracking-wider text-[#94A3B8]">Verified Titles</div>
                  </div>
                  <div>
                    <div className="text-xl font-bold text-white tabular-nums">24h</div>
                    <div className="text-[11px] uppercase tracking-wider text-[#94A3B8]">Facility SLA</div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Featured Residences */}
      <section className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[#B87D2B]">
              Available Portfolio
            </p>
            <h2 className="font-display mt-2 text-3xl font-bold text-[#0B1220] sm:text-4xl">
              Featured Residences Ready for Lease
            </h2>
          </div>
          <Link
            href="/listings"
            className="inline-flex items-center gap-2 text-sm font-semibold text-[#0B1220] hover:text-[#B87D2B] transition-colors"
          >
            Explore All Residences &amp; Area Map <ArrowRight className="h-4 w-4" />
          </Link>
        </div>

        {isLoading ? (
          <div className="mt-8 grid grid-cols-1 gap-6 md:grid-cols-3">
            {[1, 2, 3].map((i) => (
              <div key={i} className="h-96 animate-pulse rounded-2xl border border-[#E5E0D8] bg-white" />
            ))}
          </div>
        ) : (
          <div className="mt-8 grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
            {(featuredData?.data || []).map((item) => (
              <ListingCard key={item.id} item={item} />
            ))}
          </div>
        )}
      </section>

      {/* Lifecycle Architecture Band */}
      <section className="border-y border-[#E5E0D8] bg-white py-16">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="max-w-2xl">
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[#B87D2B]">
              End-to-End Governance
            </p>
            <h2 className="font-display mt-2 text-3xl font-bold text-[#0B1220] sm:text-4xl">
              Built Around Real Tenancy Accountability
            </h2>
          </div>

          <div className="mt-10 grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {LIFECYCLE_STAGES.map((stage) => {
              const Icon = stage.icon;
              return (
                <div
                  key={stage.step}
                  className="rounded-2xl border border-[#E5E0D8] bg-[#FAF8F4] p-6"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-display text-2xl font-bold text-[#B87D2B]">
                      {stage.step}
                    </span>
                    <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#0B1220] text-[#D49B42]">
                      <Icon className="h-5 w-5" />
                    </div>
                  </div>
                  <h3 className="mt-5 text-lg font-bold text-[#0B1220]">{stage.title}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-[#475569]">{stage.desc}</p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Editorial Interior & Planning Showcase */}
      <section className="mx-auto max-w-7xl px-4 pt-16 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 overflow-hidden rounded-3xl border border-[#E5E0D8] bg-[#0B1220] text-white lg:grid-cols-12">
          <div className="lg:col-span-6">
            <img
              src="/images/prop-interior.jpg"
              alt="Curated residence interior living room"
              className="h-full min-h-[280px] w-full object-cover"
            />
          </div>
          <div className="lg:col-span-6 flex flex-col justify-center p-8 sm:p-12">
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[#D49B42]">
              District Intelligence &amp; Advisory
            </p>
            <h2 className="font-display mt-2 text-3xl font-bold leading-tight sm:text-4xl">
              Compare Districts &amp; Plan Lease Economics Before You Tour
            </h2>
            <p className="mt-4 text-sm leading-relaxed text-[#CBD5E1]">
              Explore micro-market rent benchmarks across Indiranagar, Sadashivanagar, Bandra
              West, and Koregaon Park, or model owner rental yield and lessee move-in budgets in
              seconds.
            </p>
            <div className="mt-7 flex flex-wrap gap-3">
              <Link
                href="/neighborhoods"
                className="rounded-xl bg-[#D49B42] px-5 py-2.5 text-sm font-bold text-[#0B1220] hover:bg-[#E2AD58] transition-colors"
              >
                Explore Neighborhoods
              </Link>
              <Link
                href="/calculator"
                className="rounded-xl border border-[#2D3B55] px-5 py-2.5 text-sm font-semibold text-white hover:border-[#D49B42] transition-colors"
              >
                Open Yield &amp; Rent Estimator
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* Role-Based Portals */}
      <section className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
        <div className="text-center max-w-2xl mx-auto">
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[#B87D2B]">
            Dedicated Workspaces
          </p>
          <h2 className="font-display mt-2 text-3xl font-bold text-[#0B1220] sm:text-4xl">
            Tailored Controls for Every Stakeholder
          </h2>
        </div>

        <div className="mt-10 grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4">
          {PORTALS.map((portal) => (
            <Link
              key={portal.title}
              href={portal.href}
              className="group flex flex-col justify-between rounded-2xl border border-[#E5E0D8] bg-white p-6 transition-all hover:border-[#B87D2B] hover:shadow-md"
            >
              <div>
                <h3 className="font-display text-2xl font-bold text-[#0B1220] group-hover:text-[#B87D2B] transition-colors">
                  {portal.title}
                </h3>
                <p className="mt-3 text-sm leading-relaxed text-[#475569]">{portal.desc}</p>
              </div>
              <span className="mt-6 inline-flex items-center gap-1.5 text-sm font-semibold text-[#0B1220] group-hover:text-[#B87D2B]">
                {portal.cta} <ArrowRight className="h-4 w-4" />
              </span>
            </Link>
          ))}
        </div>
      </section>
    </div>
  );
}
