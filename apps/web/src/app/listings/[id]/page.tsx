'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useMutation, useQuery } from '@tanstack/react-query';
import {
  ArrowLeft,
  BedDouble,
  Calendar,
  CheckCircle2,
  FileText,
  MapPin,
  Maximize2,
  MessageSquare,
} from 'lucide-react';
import { apiFetch, ApiClientError } from '@/lib/api';
import { formatDate, formatInr, formatPropertyType } from '@/lib/format';
import { useAuth } from '@/providers/AppProviders';
import { StatusBadge } from '@/components/StatusBadge';

interface ListingDetail {
  id: string;
  unit_id: string;
  property_id: string;
  headline: string;
  summary: string;
  asking_rent: string;
  deposit_amount: string;
  available_from: string;
  min_lease_months: number;
  status: string;
  unit_number: string;
  floor: number;
  bedrooms: number;
  bathrooms: string;
  area_sqft: number;
  furnishing: string;
  occupancy_status: string;
  features: string[];
  property_title: string;
  property_type: string;
  address_line: string;
  neighborhood: string;
  city: string;
  state: string;
  postal_code: string;
  latitude: number;
  longitude: number;
  year_built: number | null;
  amenities: string[];
  image_urls: string[];
  property_description: string;
  owner_name: string;
  broker_name: string | null;
  broker_email: string | null;
  history: Array<{
    id: string;
    previous_status: string | null;
    new_status: string;
    new_rent: string | null;
    reason: string | null;
    created_at: string;
    changed_by_name: string | null;
  }>;
}

export default function ListingDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { user } = useAuth();
  const [activeTab, setActiveTab] = useState<'visit' | 'inquiry' | 'apply'>('visit');
  const [activePhotoIdx, setActivePhotoIdx] = useState(0);
  const [feedback, setFeedback] = useState<{ tone: 'ok' | 'err'; text: string } | null>(null);

  // Forms
  const [visitDate, setVisitDate] = useState('2026-12-22T11:00');
  const [visitNote, setVisitNote] = useState('');

  const [inqName, setInqName] = useState(user?.fullName || '');
  const [inqEmail, setInqEmail] = useState(user?.email || '');
  const [inqMessage, setInqMessage] = useState('');

  const [income, setIncome] = useState('250000');
  const [employer, setEmployer] = useState('');
  const [occupants, setOccupants] = useState('2');
  const [startDate, setStartDate] = useState('2027-01-01');
  const [termMonths, setTermMonths] = useState('12');
  const [appNotes, setAppNotes] = useState('');

  const { data: listing, isLoading } = useQuery({
    queryKey: ['listing-detail', id],
    queryFn: () => apiFetch<ListingDetail>(`/listings/${id}`, { skipAuth: true }),
  });

  const visitMut = useMutation({
    mutationFn: () =>
      apiFetch('/visits', {
        method: 'POST',
        body: JSON.stringify({
          listingId: id,
          scheduledAt: new Date(visitDate).toISOString(),
          feedback: visitNote || undefined,
        }),
      }),
    onSuccess: () => {
      setFeedback({ tone: 'ok', text: 'Site visit requested. Track confirmation in your Tenant Hub.' });
      setVisitNote('');
    },
    onError: (err) => {
      setFeedback({
        tone: 'err',
        text: err instanceof ApiClientError ? err.message : 'Unable to request site visit.',
      });
    },
  });

  const inquiryMut = useMutation({
    mutationFn: () =>
      apiFetch('/inquiries', {
        method: 'POST',
        body: JSON.stringify({
          listingId: id,
          prospectName: inqName || user?.fullName || 'Prospective Tenant',
          prospectEmail: inqEmail || user?.email || '',
          message: inqMessage,
        }),
      }),
    onSuccess: () => {
      setFeedback({ tone: 'ok', text: 'Inquiry sent to the assigned leasing broker.' });
      setInqMessage('');
    },
    onError: (err) => {
      setFeedback({
        tone: 'err',
        text: err instanceof ApiClientError ? err.message : 'Unable to submit inquiry.',
      });
    },
  });

  const applyMut = useMutation({
    mutationFn: () =>
      apiFetch('/applications', {
        method: 'POST',
        body: JSON.stringify({
          listingId: id,
          monthlyIncome: Number(income),
          employerName: employer,
          occupantsCount: Number(occupants),
          desiredStartDate: startDate,
          desiredTermMonths: Number(termMonths),
          notes: appNotes || undefined,
        }),
      }),
    onSuccess: () => {
      setFeedback({
        tone: 'ok',
        text: 'Rental application submitted for owner & broker underwriting review.',
      });
    },
    onError: (err) => {
      setFeedback({
        tone: 'err',
        text: err instanceof ApiClientError ? err.message : 'Unable to submit application.',
      });
    },
  });

  if (isLoading) {
    return (
      <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
        <div className="h-96 animate-pulse rounded-2xl border border-[#E5E0D8] bg-white" />
      </div>
    );
  }

  if (!listing) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-20 text-center">
        <h1 className="font-display text-3xl font-bold">Residence Not Found</h1>
        <Link href="/listings" className="mt-4 inline-block text-sm font-semibold text-[#B87D2B]">
          Back to Residences
        </Link>
      </div>
    );
  }

  const gallery =
    Array.isArray(listing.image_urls) && listing.image_urls.length > 0
      ? listing.image_urls
      : ['/images/prop-aurelia.jpg', '/images/prop-interior.jpg'];
  const imageSrc = gallery[activePhotoIdx] || gallery[0];

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
      <Link
        href="/listings"
        className="inline-flex items-center gap-2 text-sm font-semibold text-[#475569] hover:text-[#0B1220]"
      >
        <ArrowLeft className="h-4 w-4" /> Back to Residences
      </Link>

      <div className="mt-6 grid grid-cols-1 gap-8 lg:grid-cols-12">
        {/* Left Dossier Column */}
        <div className="lg:col-span-7 space-y-6">
          <div className="space-y-3">
            <div className="overflow-hidden rounded-2xl border border-[#E5E0D8] bg-[#0B1220]">
              <img src={imageSrc} alt={listing.property_title} className="aspect-[16/10] w-full object-cover" />
            </div>
            {gallery.length > 1 && (
              <div className="grid grid-cols-4 gap-3">
                {gallery.map((src, idx) => (
                  <button
                    key={src}
                    type="button"
                    onClick={() => setActivePhotoIdx(idx)}
                    className={`overflow-hidden rounded-xl border-2 transition-all cursor-pointer ${
                      idx === activePhotoIdx ? 'border-[#B87D2B]' : 'border-[#E5E0D8] opacity-75 hover:opacity-100'
                    }`}
                  >
                    <img src={src} alt={`${listing.property_title} view ${idx + 1}`} className="aspect-[16/10] w-full object-cover" />
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="rounded-2xl border border-[#E5E0D8] bg-white p-6 sm:p-8">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <span className="text-xs font-semibold uppercase tracking-[0.18em] text-[#B87D2B]">
                {formatPropertyType(listing.property_type)} · Unit {listing.unit_number}
              </span>
              <StatusBadge status={listing.occupancy_status} />
            </div>

            <h1 className="font-display mt-2 text-3xl font-bold text-[#0B1220] sm:text-4xl">
              {listing.property_title}
            </h1>
            <p className="mt-1 flex items-center gap-1.5 text-sm text-[#64748B]">
              <MapPin className="h-4 w-4 text-[#B87D2B]" />
              {listing.address_line}, {listing.neighborhood}, {listing.city}, {listing.state} {listing.postal_code}
            </p>

            <p className="mt-4 text-base font-medium text-[#0B1220]">{listing.headline}</p>
            <p className="mt-2 text-sm leading-relaxed text-[#475569]">{listing.summary}</p>
            <p className="mt-3 text-sm leading-relaxed text-[#475569]">{listing.property_description}</p>

            {/* Key Specs */}
            <div className="mt-6 grid grid-cols-2 gap-4 rounded-xl border border-[#F1EDE5] bg-[#FAF8F4] p-4 sm:grid-cols-4">
              <div>
                <div className="text-xs text-[#64748B]">Bedrooms</div>
                <div className="mt-1 flex items-center gap-1.5 font-bold text-[#0B1220]">
                  <BedDouble className="h-4 w-4 text-[#B87D2B]" /> {listing.bedrooms} BHK
                </div>
              </div>
              <div>
                <div className="text-xs text-[#64748B]">Carpet Area</div>
                <div className="mt-1 flex items-center gap-1.5 font-bold text-[#0B1220] tabular-nums">
                  <Maximize2 className="h-4 w-4 text-[#B87D2B]" /> {listing.area_sqft} sq.ft
                </div>
              </div>
              <div>
                <div className="text-xs text-[#64748B]">Floor &amp; Furnishing</div>
                <div className="mt-1 font-bold text-[#0B1220] capitalize">
                  Fl {listing.floor} · {listing.furnishing.replace(/_/g, ' ')}
                </div>
              </div>
              <div>
                <div className="text-xs text-[#64748B]">Available From</div>
                <div className="mt-1 font-bold text-[#0B1220]">{formatDate(listing.available_from)}</div>
              </div>
            </div>

            {/* Amenities & Features */}
            <div className="mt-6">
              <h2 className="text-xs font-semibold uppercase tracking-wider text-[#64748B]">
                Estate Amenities &amp; Unit Features
              </h2>
              <div className="mt-3 flex flex-wrap gap-2">
                {[...(listing.amenities || []), ...(listing.features || [])].map((tag) => (
                  <span
                    key={tag}
                    className="rounded-lg border border-[#E5E0D8] bg-[#FAF8F4] px-3 py-1 text-xs font-medium text-[#334155]"
                  >
                    {tag}
                  </span>
                ))}
              </div>
            </div>

            {/* Coordinates & Listing History */}
            <div className="mt-6 border-t border-[#F1EDE5] pt-6">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#64748B]">
                <span>
                  Coordinates: {listing.latitude.toFixed(4)}° N, {listing.longitude.toFixed(4)}° E
                </span>
                {listing.broker_name && <span>Leasing Advisor: {listing.broker_name}</span>}
              </div>

              {listing.history && listing.history.length > 0 && (
                <div className="mt-4">
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-[#64748B]">
                    Listing Timeline
                  </h3>
                  <ul className="mt-2 space-y-2 text-xs text-[#475569]">
                    {listing.history.map((h) => (
                      <li key={h.id} className="flex items-center justify-between border-b border-[#F8F6F2] pb-1.5">
                        <span>
                          Status: <strong>{h.new_status}</strong>
                          {h.reason ? ` — ${h.reason}` : ''}
                        </span>
                        <span className="tabular-nums">{formatDate(h.created_at)}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Right Action Column */}
        <div className="lg:col-span-5">
          <div className="sticky top-24 rounded-2xl border border-[#E5E0D8] bg-white p-6 shadow-sm">
            <div className="flex items-baseline justify-between border-b border-[#F1EDE5] pb-4">
              <div>
                <div className="text-xs uppercase tracking-wider text-[#64748B]">Monthly Lease</div>
                <div className="text-3xl font-bold text-[#0B1220] tabular-nums">
                  {formatInr(listing.asking_rent)}
                  <span className="text-sm font-normal text-[#64748B]">/month</span>
                </div>
              </div>
              <div className="text-right">
                <div className="text-xs text-[#64748B]">Security Deposit</div>
                <div className="text-base font-bold text-[#0B1220] tabular-nums">
                  {formatInr(listing.deposit_amount)}
                </div>
              </div>
            </div>

            {/* Action Tabs */}
            <div className="mt-5 grid grid-cols-3 gap-1.5 rounded-xl bg-[#FAF8F4] p-1">
              <button
                type="button"
                onClick={() => {
                  setActiveTab('visit');
                  setFeedback(null);
                }}
                className={`flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-semibold transition-colors cursor-pointer ${
                  activeTab === 'visit' ? 'bg-[#0B1220] text-white' : 'text-[#475569]'
                }`}
              >
                <Calendar className="h-3.5 w-3.5" /> Tour
              </button>
              <button
                type="button"
                onClick={() => {
                  setActiveTab('inquiry');
                  setFeedback(null);
                }}
                className={`flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-semibold transition-colors cursor-pointer ${
                  activeTab === 'inquiry' ? 'bg-[#0B1220] text-white' : 'text-[#475569]'
                }`}
              >
                <MessageSquare className="h-3.5 w-3.5" /> Inquire
              </button>
              <button
                type="button"
                onClick={() => {
                  setActiveTab('apply');
                  setFeedback(null);
                }}
                className={`flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-semibold transition-colors cursor-pointer ${
                  activeTab === 'apply' ? 'bg-[#0B1220] text-white' : 'text-[#475569]'
                }`}
              >
                <FileText className="h-3.5 w-3.5" /> Apply
              </button>
            </div>

            {feedback && (
              <div
                className={`mt-4 rounded-xl border p-3 text-xs font-medium ${
                  feedback.tone === 'ok'
                    ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                    : 'border-red-200 bg-red-50 text-red-900'
                }`}
              >
                {feedback.text}
              </div>
            )}

            {activeTab === 'visit' && (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  visitMut.mutate();
                }}
                className="mt-5 space-y-4"
              >
                {!user && (
                  <p className="rounded-lg bg-amber-50 p-3 text-xs text-amber-900">
                    Please <Link href="/auth/login" className="underline font-semibold">sign in</Link> to
                    schedule a confirmed property tour.
                  </p>
                )}
                <div>
                  <label className="block text-xs font-semibold text-[#334155]">
                    Preferred Date &amp; Time
                  </label>
                  <input
                    type="datetime-local"
                    required
                    value={visitDate}
                    onChange={(e) => setVisitDate(e.target.value)}
                    className="mt-1.5 w-full rounded-lg border border-[#E5E0D8] px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#334155]">
                    Notes for Advisor
                  </label>
                  <textarea
                    rows={3}
                    value={visitNote}
                    onChange={(e) => setVisitNote(e.target.value)}
                    placeholder="Parking access, family viewing, or floorplan questions..."
                    className="mt-1.5 w-full rounded-lg border border-[#E5E0D8] px-3 py-2 text-sm"
                  />
                </div>
                <button
                  type="submit"
                  disabled={!user || visitMut.isPending}
                  className="w-full rounded-xl bg-[#0B1220] py-3 text-sm font-semibold text-white hover:bg-[#1E293B] disabled:opacity-50 cursor-pointer"
                >
                  {visitMut.isPending ? 'Scheduling...' : 'Request Private Site Visit'}
                </button>
              </form>
            )}

            {activeTab === 'inquiry' && (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  inquiryMut.mutate();
                }}
                className="mt-5 space-y-4"
              >
                <div>
                  <label className="block text-xs font-semibold text-[#334155]">Your Name</label>
                  <input
                    type="text"
                    required
                    value={inqName}
                    onChange={(e) => setInqName(e.target.value)}
                    className="mt-1.5 w-full rounded-lg border border-[#E5E0D8] px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#334155]">Email Address</label>
                  <input
                    type="email"
                    required
                    value={inqEmail}
                    onChange={(e) => setInqEmail(e.target.value)}
                    className="mt-1.5 w-full rounded-lg border border-[#E5E0D8] px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#334155]">Message</label>
                  <textarea
                    rows={3}
                    required
                    minLength={5}
                    value={inqMessage}
                    onChange={(e) => setInqMessage(e.target.value)}
                    placeholder="Ask about lease flexibility, corporate terms, or pet policies..."
                    className="mt-1.5 w-full rounded-lg border border-[#E5E0D8] px-3 py-2 text-sm"
                  />
                </div>
                <button
                  type="submit"
                  disabled={inquiryMut.isPending}
                  className="w-full rounded-xl bg-[#0B1220] py-3 text-sm font-semibold text-white hover:bg-[#1E293B] disabled:opacity-50 cursor-pointer"
                >
                  {inquiryMut.isPending ? 'Sending...' : 'Send Inquiry to Broker'}
                </button>
              </form>
            )}

            {activeTab === 'apply' && (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  applyMut.mutate();
                }}
                className="mt-5 space-y-3.5"
              >
                {!user && (
                  <p className="rounded-lg bg-amber-50 p-3 text-xs text-amber-900">
                    Please <Link href="/auth/login" className="underline font-semibold">sign in</Link> to
                    submit an underwriting application.
                  </p>
                )}
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-[#334155]">
                      Monthly Income (₹)
                    </label>
                    <input
                      type="number"
                      required
                      min={0}
                      value={income}
                      onChange={(e) => setIncome(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-[#E5E0D8] px-3 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#334155]">Occupants</label>
                    <input
                      type="number"
                      required
                      min={1}
                      max={15}
                      value={occupants}
                      onChange={(e) => setOccupants(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-[#E5E0D8] px-3 py-2 text-sm"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#334155]">
                    Employer / Organization
                  </label>
                  <input
                    type="text"
                    required
                    minLength={2}
                    value={employer}
                    onChange={(e) => setEmployer(e.target.value)}
                    placeholder="Company or practice name"
                    className="mt-1 w-full rounded-lg border border-[#E5E0D8] px-3 py-2 text-sm"
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-[#334155]">
                      Desired Move-in
                    </label>
                    <input
                      type="date"
                      required
                      value={startDate}
                      onChange={(e) => setStartDate(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-[#E5E0D8] px-3 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#334155]">Term (Months)</label>
                    <input
                      type="number"
                      required
                      min={listing.min_lease_months}
                      max={60}
                      value={termMonths}
                      onChange={(e) => setTermMonths(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-[#E5E0D8] px-3 py-2 text-sm"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#334155]">Application Notes</label>
                  <textarea
                    rows={2}
                    value={appNotes}
                    onChange={(e) => setAppNotes(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-[#E5E0D8] px-3 py-2 text-sm"
                  />
                </div>
                <button
                  type="submit"
                  disabled={!user || applyMut.isPending}
                  className="w-full rounded-xl bg-[#B87D2B] py-3 text-sm font-bold text-white hover:bg-[#9E6820] disabled:opacity-50 cursor-pointer"
                >
                  <span className="inline-flex items-center gap-1.5">
                    <CheckCircle2 className="h-4 w-4" />
                    {applyMut.isPending ? 'Submitting...' : 'Submit Rental Application'}
                  </span>
                </button>
              </form>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
