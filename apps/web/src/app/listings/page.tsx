'use client';

import React, { Suspense, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import { Compass, Filter, MapPin, SlidersHorizontal } from 'lucide-react';
import { apiFetch, apiFetchWithMeta } from '@/lib/api';
import { formatInr } from '@/lib/format';
import { ListingCard, ListingSummary } from '@/components/ListingCard';

const CITY_ANCHORS: Record<string, { label: string; lat: number; lon: number }> = {
  bengaluru: { label: 'Bengaluru Central', lat: 12.9716, lon: 77.5946 },
  mumbai: { label: 'Bandra / Mumbai', lat: 19.0596, lon: 72.8295 },
  pune: { label: 'Pune / Koregaon', lat: 18.5362, lon: 73.894 },
};

interface GeoSearchResponse {
  engine: string;
  result: {
    total_matched: number;
    approximation_method: string;
    hits: Array<ListingSummary & { distance_km: number; rent_per_sqft: number }>;
    area_analytics: Array<{
      neighborhood: string;
      city: string;
      listing_count: number;
      vacant_count: number;
      avg_rent: number;
      median_rent_per_sqft: number;
      avg_distance_km: number;
    }>;
  };
}

function ListingsDirectoryContent() {
  const sp = useSearchParams();
  const [searchText, setSearchText] = useState(sp.get('q') || '');
  const [city, setCity] = useState(sp.get('city') || '');
  const [propertyType, setPropertyType] = useState('');
  const [minBedrooms, setMinBedrooms] = useState('');
  const [maxRent, setMaxRent] = useState(sp.get('maxRent') || '');
  const [geoMode, setGeoMode] = useState(false);
  const [anchorKey, setAnchorKey] = useState('bengaluru');
  const [radiusKm, setRadiusKm] = useState(25);

  const queryParams = new URLSearchParams();
  if (searchText.trim()) queryParams.set('q', searchText.trim());
  if (city) queryParams.set('city', city);
  if (propertyType) queryParams.set('propertyType', propertyType);
  if (minBedrooms) queryParams.set('minBedrooms', minBedrooms);
  if (maxRent) queryParams.set('maxRent', maxRent);

  const { data: standardData, isLoading: loadingStd } = useQuery({
    queryKey: ['listings', queryParams.toString()],
    enabled: !geoMode,
    queryFn: () =>
      apiFetchWithMeta<ListingSummary[]>(`/listings?${queryParams.toString()}`, { skipAuth: true }),
  });

  const anchor = CITY_ANCHORS[anchorKey] || CITY_ANCHORS.bengaluru;
  const geoParams = new URLSearchParams({
    lat: String(anchor.lat),
    lon: String(anchor.lon),
    radiusKm: String(radiusKm),
    ...(city ? { city } : {}),
    ...(propertyType ? { propertyType } : {}),
    ...(minBedrooms ? { minBedrooms } : {}),
    ...(maxRent ? { maxRent } : {}),
  });

  const { data: geoData, isLoading: loadingGeo } = useQuery({
    queryKey: ['geo-search', geoParams.toString()],
    enabled: geoMode,
    queryFn: () =>
      apiFetch<GeoSearchResponse>(`/analytics/geo-search?${geoParams.toString()}`, { skipAuth: true }),
  });

  const isLoading = geoMode ? loadingGeo : loadingStd;

  const displayedItems: ListingSummary[] = geoMode
    ? (geoData?.result.hits || []).map((h) => ({
        ...h,
        id: (h as unknown as { listing_id: string }).listing_id || h.id,
        property_title: (h as unknown as { title: string }).title || h.property_title,
        bathrooms: h.bathrooms || 2,
        deposit_amount: h.deposit_amount ?? Number(h.asking_rent) * 3,
        available_from: h.available_from || new Date().toISOString().slice(0, 10),
        min_lease_months: 12,
        status: 'active',
        unit_number: h.unit_number || 'Suite',
        furnishing: h.furnishing || 'fully_furnished',
        image_urls: h.image_urls || ['/images/prop-aurelia.svg'],
      }))
    : standardData?.data || [];

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
      <div className="flex flex-col justify-between gap-4 border-b border-[#E5E0D8] pb-6 sm:flex-row sm:items-end">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[#B87D2B]">
            Verified Inventory
          </p>
          <h1 className="font-display mt-1 text-3xl font-bold text-[#0B1220] sm:text-4xl">
            Residences &amp; Neighborhood Explorer
          </h1>
        </div>
        <button
          type="button"
          onClick={() => setGeoMode((m) => !m)}
          className={`inline-flex items-center gap-2 rounded-xl border px-4 py-2.5 text-sm font-semibold transition-colors cursor-pointer ${
            geoMode
              ? 'border-[#0B1220] bg-[#0B1220] text-[#D49B42]'
              : 'border-[#E5E0D8] bg-white text-[#0B1220] hover:border-[#B87D2B]'
          }`}
        >
          <Compass className="h-4 w-4" />
          {geoMode ? 'Radius Geo-Search Active' : 'Enable Radius Geo-Search'}
        </button>
      </div>

      {/* Filter Bar */}
      <div className="mt-6 rounded-2xl border border-[#E5E0D8] bg-white p-5 shadow-xs">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-[#64748B]">
              Keyword
            </label>
            <input
              type="text"
              value={searchText}
              onChange={(e) => setSearchText(e.target.value)}
              placeholder="Area or estate name"
              disabled={geoMode}
              className="mt-1.5 w-full rounded-lg border border-[#E5E0D8] bg-[#FAF8F4] px-3 py-2 text-sm focus:border-[#B87D2B] focus:outline-none disabled:opacity-50"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-[#64748B]">
              City
            </label>
            <select
              value={city}
              onChange={(e) => setCity(e.target.value)}
              className="mt-1.5 w-full rounded-lg border border-[#E5E0D8] bg-[#FAF8F4] px-3 py-2 text-sm focus:border-[#B87D2B] focus:outline-none"
            >
              <option value="">All Cities</option>
              <option value="Bengaluru">Bengaluru</option>
              <option value="Mumbai">Mumbai</option>
              <option value="Pune">Pune</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-[#64748B]">
              Property Type
            </label>
            <select
              value={propertyType}
              onChange={(e) => setPropertyType(e.target.value)}
              className="mt-1.5 w-full rounded-lg border border-[#E5E0D8] bg-[#FAF8F4] px-3 py-2 text-sm focus:border-[#B87D2B] focus:outline-none"
            >
              <option value="">All Types</option>
              <option value="apartment_complex">Apartment Residence</option>
              <option value="villa">Private Villa</option>
              <option value="penthouse">Penthouse</option>
              <option value="studio_loft">Design Loft</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-[#64748B]">
              Min Bedrooms
            </label>
            <select
              value={minBedrooms}
              onChange={(e) => setMinBedrooms(e.target.value)}
              className="mt-1.5 w-full rounded-lg border border-[#E5E0D8] bg-[#FAF8F4] px-3 py-2 text-sm focus:border-[#B87D2B] focus:outline-none"
            >
              <option value="">Any</option>
              <option value="1">1+ Bedroom</option>
              <option value="2">2+ Bedrooms</option>
              <option value="3">3+ Bedrooms</option>
              <option value="4">4+ Bedrooms</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-[#64748B]">
              Max Rent (₹/mo)
            </label>
            <input
              type="number"
              min="0"
              value={maxRent}
              onChange={(e) => setMaxRent(e.target.value)}
              placeholder="e.g. 150000"
              className="mt-1.5 w-full rounded-lg border border-[#E5E0D8] bg-[#FAF8F4] px-3 py-2 text-sm focus:border-[#B87D2B] focus:outline-none"
            />
          </div>
        </div>

        {geoMode && (
          <div className="mt-4 flex flex-col gap-4 border-t border-[#F1EDE5] pt-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex flex-wrap items-center gap-4">
              <div className="flex items-center gap-2 text-xs font-semibold text-[#0B1220]">
                <MapPin className="h-4 w-4 text-[#B87D2B]" />
                Origin Hub:
              </div>
              <select
                value={anchorKey}
                onChange={(e) => setAnchorKey(e.target.value)}
                className="rounded-lg border border-[#E5E0D8] bg-[#FAF8F4] px-3 py-1.5 text-sm"
              >
                {Object.entries(CITY_ANCHORS).map(([key, val]) => (
                  <option key={key} value={key}>
                    {val.label} ({val.lat.toFixed(2)}, {val.lon.toFixed(2)})
                  </option>
                ))}
              </select>
            </div>
            <div className="flex items-center gap-3">
              <SlidersHorizontal className="h-4 w-4 text-[#64748B]" />
              <span className="text-xs font-semibold text-[#334155] tabular-nums">
                Radius: {radiusKm} km
              </span>
              <input
                type="range"
                min={2}
                max={100}
                value={radiusKm}
                onChange={(e) => setRadiusKm(Number(e.target.value))}
                className="accent-[#B87D2B]"
              />
            </div>
          </div>
        )}
      </div>

      {/* Neighborhood Area Analytics */}
      {geoMode && geoData && geoData.result.area_analytics.length > 0 && (
        <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {geoData.result.area_analytics.map((area) => (
            <div
              key={`${area.city}-${area.neighborhood}`}
              className="rounded-xl border border-[#E5E0D8] bg-[#0B1220] p-4 text-white"
            >
              <div className="text-xs uppercase tracking-wider text-[#D49B42]">
                {area.city} · Neighborhood Pulse
              </div>
              <div className="font-display mt-1 text-xl font-bold">{area.neighborhood}</div>
              <div className="mt-3 grid grid-cols-3 gap-2 text-xs">
                <div>
                  <div className="text-[#94A3B8]">Avg Rent</div>
                  <div className="font-semibold tabular-nums">{formatInr(area.avg_rent)}</div>
                </div>
                <div>
                  <div className="text-[#94A3B8]">Median / sq.ft</div>
                  <div className="font-semibold tabular-nums">₹{area.median_rent_per_sqft}</div>
                </div>
                <div>
                  <div className="text-[#94A3B8]">Avg Dist</div>
                  <div className="font-semibold tabular-nums">{area.avg_distance_km} km</div>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Results Count */}
      <div className="mt-6 flex items-center justify-between text-sm text-[#64748B]">
        <span className="inline-flex items-center gap-1.5">
          <Filter className="h-4 w-4 text-[#B87D2B]" />
          Showing <strong className="text-[#0B1220]">{displayedItems.length}</strong> residence(s)
        </span>
      </div>

      {/* Results Grid */}
      {isLoading ? (
        <div className="mt-6 grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-96 animate-pulse rounded-2xl border border-[#E5E0D8] bg-white" />
          ))}
        </div>
      ) : displayedItems.length === 0 ? (
        <div className="mt-10 rounded-2xl border border-[#E5E0D8] bg-white p-12 text-center">
          <h3 className="font-display text-2xl font-bold text-[#0B1220]">No Matching Residences</h3>
          <p className="mt-2 text-sm text-[#64748B]">
            Try broadening your rent ceiling, city filter, or search radius.
          </p>
        </div>
      ) : (
        <div className="mt-6 grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
          {displayedItems.map((item) => (
            <ListingCard key={item.id} item={item} />
          ))}
        </div>
      )}
    </div>
  );
}

export default function ListingsPage() {
  return (
    <Suspense fallback={<div className="mx-auto max-w-7xl p-8">Loading residences...</div>}>
      <ListingsDirectoryContent />
    </Suspense>
  );
}
