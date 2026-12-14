'use client';

import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Building2, Check, FilePlus2, Plus, X } from 'lucide-react';
import { apiFetch, ApiClientError } from '@/lib/api';
import { formatDate, formatInr, formatPropertyType } from '@/lib/format';
import { PortalGuard } from '@/components/PortalGuard';
import { StatusBadge } from '@/components/StatusBadge';

interface PropertyRow {
  id: string;
  title: string;
  property_type: string;
  neighborhood: string;
  city: string;
  total_units: number;
  occupied_units: number;
  valuation_estimate: string;
}

interface ApplicationRow {
  id: string;
  unit_id: string;
  property_id: string;
  applicant_id: string;
  applicant_name: string;
  applicant_email: string;
  property_title: string;
  unit_number: string;
  monthly_income: string;
  monthly_rent: string;
  security_deposit: string;
  employer_name: string;
  desired_start_date: string;
  desired_term_months: number;
  status: string;
}

export default function OwnerPortalPage() {
  const qc = useQueryClient();
  const [banner, setBanner] = useState<{ tone: 'ok' | 'err'; text: string } | null>(null);
  const [showAddProp, setShowAddProp] = useState(false);

  const [propTitle, setPropTitle] = useState('');
  const [propType, setPropType] = useState('apartment_complex');
  const [addressLine, setAddressLine] = useState('');
  const [neighborhood, setNeighborhood] = useState('');
  const [city, setCity] = useState('Bengaluru');
  const [stateName, setStateName] = useState('Karnataka');
  const [postalCode, setPostalCode] = useState('560038');
  const [description, setDescription] = useState('');
  const [valuation, setValuation] = useState('45000000');

  const { data: properties = [], isLoading: loadingProps } = useQuery({
    queryKey: ['owner-properties'],
    queryFn: () => apiFetch<PropertyRow[]>('/properties'),
  });

  const { data: applications = [], isLoading: loadingApps } = useQuery({
    queryKey: ['owner-applications'],
    queryFn: () => apiFetch<ApplicationRow[]>('/applications'),
  });

  const addPropertyMut = useMutation({
    mutationFn: () =>
      apiFetch('/properties', {
        method: 'POST',
        body: JSON.stringify({
          title: propTitle,
          propertyType: propType,
          addressLine,
          neighborhood,
          city,
          state: stateName,
          postalCode,
          description,
          valuationEstimate: Number(valuation) || 0,
          amenities: ['Concierge', 'Covered Parking', 'Power Backup'],
        }),
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['owner-properties'] });
      setShowAddProp(false);
      setPropTitle('');
      setAddressLine('');
      setDescription('');
      setBanner({ tone: 'ok', text: 'Property registered to your portfolio.' });
    },
    onError: (err) => {
      setBanner({
        tone: 'err',
        text: err instanceof ApiClientError ? err.message : 'Could not create property.',
      });
    },
  });

  const reviewAppMut = useMutation({
    mutationFn: ({ id, status }: { id: string; status: 'approved' | 'rejected' }) =>
      apiFetch(`/applications/${id}/status`, {
        method: 'PATCH',
        body: JSON.stringify({
          status,
          decisionReason: status === 'approved' ? 'Approved by property owner' : 'Declined during underwriting',
        }),
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['owner-applications'] });
      setBanner({ tone: 'ok', text: 'Application decision recorded.' });
    },
    onError: (err) => {
      setBanner({
        tone: 'err',
        text: err instanceof ApiClientError ? err.message : 'Unable to update application.',
      });
    },
  });

  const draftLeaseMut = useMutation({
    mutationFn: (app: ApplicationRow) => {
      const startIso = String(app.desired_start_date).slice(0, 10);
      const start = new Date(`${startIso}T00:00:00Z`);
      start.setUTCMonth(start.getUTCMonth() + app.desired_term_months);
      start.setUTCDate(start.getUTCDate() - 1);
      const endIso = start.toISOString().slice(0, 10);

      return apiFetch('/leases', {
        method: 'POST',
        body: JSON.stringify({
          applicationId: app.id,
          unitId: app.unit_id,
          tenantId: app.applicant_id,
          startDate: startIso,
          endDate: endIso,
          monthlyRent: Number(app.monthly_rent),
          securityDeposit: Number(app.security_deposit),
        }),
      });
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['leases'] });
      setBanner({
        tone: 'ok',
        text: 'Lease drafted and sent for sandbox e-signature. Open the Leases page to sign and activate.',
      });
    },
    onError: (err) => {
      setBanner({
        tone: 'err',
        text: err instanceof ApiClientError ? err.message : 'Could not draft lease.',
      });
    },
  });

  return (
    <PortalGuard allowedRoles={['owner', 'admin']}>
      <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8 space-y-8">
        <div className="flex flex-col justify-between gap-4 border-b border-[#E5E0D8] pb-6 sm:flex-row sm:items-end">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[#B87D2B]">
              Asset Governance
            </p>
            <h1 className="font-display mt-1 text-3xl font-bold text-[#0B1220] sm:text-4xl">
              Owner Portfolio &amp; Underwriting
            </h1>
          </div>
          <button
            type="button"
            onClick={() => setShowAddProp((s) => !s)}
            className="inline-flex items-center gap-2 rounded-xl bg-[#0B1220] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#1E293B] cursor-pointer"
          >
            <Plus className="h-4 w-4 text-[#D49B42]" /> Register New Property
          </button>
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

        {showAddProp && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              addPropertyMut.mutate();
            }}
            className="rounded-2xl border border-[#E5E0D8] bg-white p-6 space-y-4 shadow-sm"
          >
            <h2 className="font-display text-2xl font-bold text-[#0B1220]">New Property Record</h2>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <input
                type="text"
                required
                placeholder="Estate Name"
                value={propTitle}
                onChange={(e) => setPropTitle(e.target.value)}
                className="rounded-lg border border-[#E5E0D8] px-3 py-2 text-sm"
              />
              <select
                value={propType}
                onChange={(e) => setPropType(e.target.value)}
                className="rounded-lg border border-[#E5E0D8] px-3 py-2 text-sm"
              >
                <option value="apartment_complex">Apartment Residence</option>
                <option value="villa">Private Villa</option>
                <option value="penthouse">Penthouse</option>
                <option value="studio_loft">Design Loft</option>
                <option value="commercial">Commercial Suite</option>
              </select>
              <input
                type="number"
                required
                placeholder="Estimated Valuation (₹)"
                value={valuation}
                onChange={(e) => setValuation(e.target.value)}
                className="rounded-lg border border-[#E5E0D8] px-3 py-2 text-sm"
              />
              <input
                type="text"
                required
                placeholder="Street Address"
                value={addressLine}
                onChange={(e) => setAddressLine(e.target.value)}
                className="rounded-lg border border-[#E5E0D8] px-3 py-2 text-sm"
              />
              <input
                type="text"
                required
                placeholder="Neighborhood"
                value={neighborhood}
                onChange={(e) => setNeighborhood(e.target.value)}
                className="rounded-lg border border-[#E5E0D8] px-3 py-2 text-sm"
              />
              <div className="grid grid-cols-3 gap-2">
                <input
                  type="text"
                  required
                  placeholder="City"
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  className="rounded-lg border border-[#E5E0D8] px-2 py-2 text-sm"
                />
                <input
                  type="text"
                  required
                  placeholder="State"
                  value={stateName}
                  onChange={(e) => setStateName(e.target.value)}
                  className="rounded-lg border border-[#E5E0D8] px-2 py-2 text-sm"
                />
                <input
                  type="text"
                  required
                  placeholder="PIN"
                  value={postalCode}
                  onChange={(e) => setPostalCode(e.target.value)}
                  className="rounded-lg border border-[#E5E0D8] px-2 py-2 text-sm"
                />
              </div>
            </div>
            <textarea
              required
              minLength={10}
              rows={2}
              placeholder="Architectural & operational summary..."
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full rounded-lg border border-[#E5E0D8] px-3 py-2 text-sm"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowAddProp(false)}
                className="rounded-lg border border-[#E5E0D8] px-4 py-2 text-sm font-semibold"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={addPropertyMut.isPending}
                className="rounded-lg bg-[#0B1220] px-5 py-2 text-sm font-semibold text-white"
              >
                {addPropertyMut.isPending ? 'Saving...' : 'Save Property'}
              </button>
            </div>
          </form>
        )}

        {/* Properties Grid */}
        <section>
          <h2 className="font-display text-2xl font-bold text-[#0B1220]">Managed Properties</h2>
          {loadingProps ? (
            <div className="mt-4 h-32 animate-pulse rounded-2xl bg-white border border-[#E5E0D8]" />
          ) : (
            <div className="mt-4 grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
              {properties.map((p) => (
                <div
                  key={p.id}
                  className="rounded-2xl border border-[#E5E0D8] bg-white p-5 shadow-xs"
                >
                  <div className="flex items-start justify-between">
                    <span className="text-xs font-semibold uppercase tracking-wider text-[#B87D2B]">
                      {formatPropertyType(p.property_type)}
                    </span>
                    <Building2 className="h-5 w-5 text-[#0B1220]" />
                  </div>
                  <h3 className="font-display mt-2 text-xl font-bold text-[#0B1220]">{p.title}</h3>
                  <p className="text-xs text-[#64748B]">
                    {p.neighborhood}, {p.city}
                  </p>
                  <div className="mt-4 grid grid-cols-3 gap-2 border-t border-[#F1EDE5] pt-3 text-xs">
                    <div>
                      <div className="text-[#64748B]">Units</div>
                      <div className="font-bold text-[#0B1220] tabular-nums">{p.total_units}</div>
                    </div>
                    <div>
                      <div className="text-[#64748B]">Occupied</div>
                      <div className="font-bold text-emerald-700 tabular-nums">{p.occupied_units}</div>
                    </div>
                    <div>
                      <div className="text-[#64748B]">Valuation</div>
                      <div className="font-bold text-[#0B1220] tabular-nums">
                        {formatInr(p.valuation_estimate)}
                      </div>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Applications Underwriting Queue */}
        <section>
          <h2 className="font-display text-2xl font-bold text-[#0B1220]">
            Tenant Applications Queue
          </h2>
          {loadingApps ? (
            <div className="mt-4 h-40 animate-pulse rounded-2xl bg-white border border-[#E5E0D8]" />
          ) : applications.length === 0 ? (
            <p className="mt-4 rounded-xl border border-[#E5E0D8] bg-white p-6 text-sm text-[#64748B]">
              No applications received yet.
            </p>
          ) : (
            <div className="mt-4 overflow-x-auto rounded-2xl border border-[#E5E0D8] bg-white">
              <table className="min-w-full divide-y divide-[#F1EDE5] text-sm">
                <thead className="bg-[#FAF8F4] text-left text-xs font-semibold uppercase tracking-wider text-[#64748B]">
                  <tr>
                    <th className="px-4 py-3">Applicant</th>
                    <th className="px-4 py-3">Residence &amp; Unit</th>
                    <th className="px-4 py-3">Monthly Income</th>
                    <th className="px-4 py-3">Target Term</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F1EDE5]">
                  {applications.map((a) => (
                    <tr key={a.id} className="hover:bg-[#FAF8F4]/60">
                      <td className="px-4 py-3">
                        <div className="font-semibold text-[#0B1220]">{a.applicant_name}</div>
                        <div className="text-xs text-[#64748B]">{a.employer_name}</div>
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-medium text-[#0B1220]">{a.property_title}</div>
                        <div className="text-xs text-[#64748B]">Unit {a.unit_number}</div>
                      </td>
                      <td className="px-4 py-3 font-semibold tabular-nums">
                        {formatInr(a.monthly_income)}
                      </td>
                      <td className="px-4 py-3 text-xs text-[#475569]">
                        {formatDate(a.desired_start_date)} ({a.desired_term_months} mo)
                      </td>
                      <td className="px-4 py-3">
                        <StatusBadge status={a.status} />
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex items-center gap-2">
                          {(a.status === 'submitted' || a.status === 'under_review') && (
                            <>
                              <button
                                type="button"
                                onClick={() => reviewAppMut.mutate({ id: a.id, status: 'approved' })}
                                className="inline-flex items-center gap-1 rounded-lg bg-emerald-700 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-800 cursor-pointer"
                              >
                                <Check className="h-3.5 w-3.5" /> Approve
                              </button>
                              <button
                                type="button"
                                onClick={() => reviewAppMut.mutate({ id: a.id, status: 'rejected' })}
                                className="inline-flex items-center gap-1 rounded-lg border border-red-200 bg-red-50 px-2.5 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-100 cursor-pointer"
                              >
                                <X className="h-3.5 w-3.5" /> Decline
                              </button>
                            </>
                          )}
                          {a.status === 'approved' && (
                            <button
                              type="button"
                              onClick={() => draftLeaseMut.mutate(a)}
                              className="inline-flex items-center gap-1 rounded-lg bg-[#0B1220] px-3 py-1.5 text-xs font-semibold text-[#D49B42] hover:bg-[#1E293B] cursor-pointer"
                            >
                              <FilePlus2 className="h-3.5 w-3.5" /> Draft Lease
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>
    </PortalGuard>
  );
}
