import React from 'react';
import Link from 'next/link';
import { ArrowUpRight, BedDouble, MapPin, Maximize2 } from 'lucide-react';
import { formatDate, formatInr, formatPropertyType } from '@/lib/format';
import { StatusBadge } from './StatusBadge';

export interface ListingSummary {
  id: string;
  unit_id: string;
  property_id: string;
  headline: string;
  summary: string;
  asking_rent: number | string;
  deposit_amount: number | string;
  available_from: string;
  min_lease_months: number;
  status: string;
  unit_number: string;
  bedrooms: number;
  bathrooms: number | string;
  area_sqft: number;
  furnishing: string;
  occupancy_status: string;
  property_title: string;
  property_type: string;
  neighborhood: string;
  city: string;
  amenities: string[];
  image_urls: string[];
  distance_km?: number;
}

export function ListingCard({ item }: { item: ListingSummary }) {
  const imageSrc =
    Array.isArray(item.image_urls) && item.image_urls.length > 0
      ? item.image_urls[0]
      : '/images/prop-aurelia.svg';

  return (
    <Link
      href={`/listings/${item.id}`}
      className="group flex flex-col overflow-hidden rounded-2xl border border-[#E5E0D8] bg-white transition-all duration-200 hover:-translate-y-0.5 hover:border-[#B87D2B] hover:shadow-lg"
    >
      <div className="relative aspect-[16/10] w-full overflow-hidden bg-[#0B1220]">
        <img
          src={imageSrc}
          alt={item.property_title}
          className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
        />
        <div className="absolute left-3 top-3 flex items-center gap-2">
          <span className="rounded-full bg-[#0B1220]/85 px-3 py-1 text-xs font-semibold text-[#FAF8F4] backdrop-blur-sm">
            {formatPropertyType(item.property_type)}
          </span>
          {item.distance_km !== undefined && (
            <span className="rounded-full bg-[#B87D2B] px-2.5 py-1 text-xs font-semibold text-white">
              {item.distance_km.toFixed(1)} km
            </span>
          )}
        </div>
        <div className="absolute right-3 top-3">
          <StatusBadge status={item.occupancy_status} />
        </div>
      </div>

      <div className="flex flex-1 flex-col p-5">
        <div className="flex items-center gap-1.5 text-xs font-medium text-[#64748B]">
          <MapPin className="h-3.5 w-3.5 text-[#B87D2B]" />
          <span>
            {item.neighborhood}, {item.city}
          </span>
          <span className="mx-1">·</span>
          <span>Unit {item.unit_number}</span>
        </div>

        <h3 className="font-display mt-2 text-xl font-bold leading-snug text-[#0B1220] group-hover:text-[#B87D2B] transition-colors">
          {item.property_title}
        </h3>
        <p className="mt-1 line-clamp-2 text-sm text-[#475569]">{item.headline}</p>

        <div className="mt-4 flex flex-wrap items-center gap-4 border-y border-[#F1EDE5] py-3 text-xs font-medium text-[#334155]">
          <span className="inline-flex items-center gap-1.5">
            <BedDouble className="h-4 w-4 text-[#B87D2B]" />
            {item.bedrooms} Bed · {Number(item.bathrooms)} Bath
          </span>
          <span className="inline-flex items-center gap-1.5 tabular-nums">
            <Maximize2 className="h-3.5 w-3.5 text-[#B87D2B]" />
            {item.area_sqft.toLocaleString('en-IN')} sq.ft
          </span>
        </div>

        <div className="mt-auto flex items-end justify-between pt-4">
          <div>
            <div className="text-[11px] uppercase tracking-wider text-[#64748B]">Monthly Rent</div>
            <div className="text-xl font-bold text-[#0B1220] tabular-nums">
              {formatInr(item.asking_rent)}
              <span className="text-xs font-normal text-[#64748B]">/mo</span>
            </div>
          </div>
          <div className="text-right">
            <div className="text-[11px] text-[#64748B]">Available {formatDate(item.available_from)}</div>
            <span className="mt-1 inline-flex items-center gap-1 text-xs font-semibold text-[#B87D2B]">
              View Dossier <ArrowUpRight className="h-3.5 w-3.5" />
            </span>
          </div>
        </div>
      </div>
    </Link>
  );
}
