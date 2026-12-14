'use client';

import React from 'react';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { ArrowRight, Compass, MapPin, Sparkles, Train } from 'lucide-react';
import { apiFetchWithMeta } from '@/lib/api';
import { formatInr } from '@/lib/format';
import { ListingSummary } from '@/components/ListingCard';

const DISTRICTS = [
  {
    name: 'Indiranagar',
    city: 'Bengaluru',
    tagline: 'Tree-lined avenues, boutique dining, and rapid East-West metro access.',
    image: '/images/prop-aurelia.jpg',
    connectivity: 'Indiranagar Metro (6 min) · Central Business Corridor (18 min)',
    highlights: ['Walkable Cafes', 'EV-Ready Estates', 'Tech Executive Hub'],
    medianSqftRent: '₹47 / sq.ft',
    typicalTerm: '11–24 months',
  },
  {
    name: 'Sadashivanagar',
    city: 'Bengaluru',
    tagline: 'Quiet diplomatic-grade avenues steps from Sankey Tank botanical promenade.',
    image: '/images/prop-veridian.jpg',
    connectivity: 'Sankey Promenade (3 min) · Kempegowda Airport Expressway (32 min)',
    highlights: ['Private Courtyard Villas', 'Low-Density Canopy', 'Solar Microgrids'],
    medianSqftRent: '₹48 / sq.ft',
    typicalTerm: '12–36 months',
  },
  {
    name: 'Bandra West',
    city: 'Mumbai',
    tagline: 'Sea-facing Pali Hill residences pairing coastal sunsets with private club culture.',
    image: '/images/prop-bandra.jpg',
    connectivity: 'Bandra-Worli Sea Link (8 min) · BKC Financial District (16 min)',
    highlights: ['Arabian Sea Panoramas', 'Valet & Biometric Lift', 'Coastal Promenade'],
    medianSqftRent: '₹71 / sq.ft',
    typicalTerm: '24–36 months',
  },
  {
    name: 'Koregaon Park',
    city: 'Pune',
    tagline: 'Shaded banyan lanes, double-height studio lofts, and creative executive campuses.',
    image: '/images/prop-meridian.jpg',
    connectivity: 'Pune Station (11 min) · Magarpatta & Viman Nagar (15 min)',
    highlights: ['Design Lofts', 'Coworking Atriums', 'Pet-Friendly Parks'],
    medianSqftRent: '₹43 / sq.ft',
    typicalTerm: '11–18 months',
  },
];

export default function NeighborhoodsPage() {
  const { data: listingsData } = useQuery({
    queryKey: ['neighborhoods-listings'],
    queryFn: () => apiFetchWithMeta<ListingSummary[]>('/listings?limit=50', { skipAuth: true }),
  });

  const listings = listingsData?.data || [];

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8 space-y-10">
      <div className="flex flex-col justify-between gap-4 border-b border-[#E5E0D8] pb-6 sm:flex-row sm:items-end">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[#B87D2B]">
            District Guides
          </p>
          <h1 className="font-display mt-1 text-3xl font-bold text-[#0B1220] sm:text-4xl">
            Neighborhoods &amp; Rental Benchmarks
          </h1>
          <p className="mt-2 max-w-2xl text-sm text-[#475569]">
            Compare verified micro-markets across Bengaluru, Mumbai, and Pune by typical lease
            horizon, transit access, and live inventory availability.
          </p>
        </div>
        <Link
          href="/listings"
          className="inline-flex items-center gap-2 rounded-xl bg-[#0B1220] px-4 py-2.5 text-sm font-semibold text-[#D49B42] hover:bg-[#1E293B]"
        >
          <Compass className="h-4 w-4" /> Open Live Residence Search
        </Link>
      </div>

      <div className="grid grid-cols-1 gap-8 lg:grid-cols-2">
        {DISTRICTS.map((d) => {
          const matching = listings.filter(
            (l) => l.neighborhood.toLowerCase() === d.name.toLowerCase()
          );
          const avgRent =
            matching.length > 0
              ? matching.reduce((sum, item) => sum + Number(item.asking_rent), 0) / matching.length
              : null;

          return (
            <article
              key={d.name}
              className="overflow-hidden rounded-2xl border border-[#E5E0D8] bg-white shadow-xs flex flex-col"
            >
              <div className="relative aspect-[16/9] w-full overflow-hidden bg-[#0B1220]">
                <img
                  src={d.image}
                  alt={`${d.name}, ${d.city}`}
                  className="h-full w-full object-cover transition-transform duration-500 hover:scale-[1.03]"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-[#0B1220]/85 via-transparent to-transparent" />
                <div className="absolute bottom-4 left-5 right-5 flex items-end justify-between text-white">
                  <div>
                    <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-[#D49B42]">
                      <MapPin className="h-3.5 w-3.5" /> {d.city}
                    </div>
                    <h2 className="font-display text-3xl font-bold">{d.name}</h2>
                  </div>
                  <span className="rounded-full bg-[#FAF8F4]/95 px-3 py-1 text-xs font-bold text-[#0B1220]">
                    {matching.length} Active {matching.length === 1 ? 'Listing' : 'Listings'}
                  </span>
                </div>
              </div>

              <div className="flex flex-1 flex-col p-6 space-y-4">
                <p className="text-sm leading-relaxed text-[#475569]">{d.tagline}</p>

                <div className="flex items-start gap-2 rounded-xl bg-[#FAF8F4] p-3 text-xs text-[#334155]">
                  <Train className="mt-0.5 h-4 w-4 shrink-0 text-[#B87D2B]" />
                  <span>{d.connectivity}</span>
                </div>

                <div className="grid grid-cols-3 gap-3 border-y border-[#F1EDE5] py-3 text-xs">
                  <div>
                    <div className="text-[#64748B]">Median / sq.ft</div>
                    <div className="mt-0.5 font-bold text-[#0B1220] tabular-nums">
                      {d.medianSqftRent}
                    </div>
                  </div>
                  <div>
                    <div className="text-[#64748B]">Live Avg Rent</div>
                    <div className="mt-0.5 font-bold text-[#0B1220] tabular-nums">
                      {avgRent ? formatInr(avgRent) : 'By Inquiry'}
                    </div>
                  </div>
                  <div>
                    <div className="text-[#64748B]">Typical Term</div>
                    <div className="mt-0.5 font-bold text-[#0B1220]">{d.typicalTerm}</div>
                  </div>
                </div>

                <div className="flex flex-wrap gap-2">
                  {d.highlights.map((tag) => (
                    <span
                      key={tag}
                      className="inline-flex items-center gap-1 rounded-lg border border-[#E5E0D8] bg-[#FAF8F4] px-2.5 py-1 text-xs font-medium text-[#334155]"
                    >
                      <Sparkles className="h-3 w-3 text-[#B87D2B]" /> {tag}
                    </span>
                  ))}
                </div>

                <div className="mt-auto pt-2">
                  <Link
                    href={`/listings?city=${encodeURIComponent(d.city)}`}
                    className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#B87D2B] hover:text-[#0B1220] transition-colors"
                  >
                    Browse {d.city} Residences <ArrowRight className="h-4 w-4" />
                  </Link>
                </div>
              </div>
            </article>
          );
        })}
      </div>
    </div>
  );
}
