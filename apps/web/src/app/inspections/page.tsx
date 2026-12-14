'use client';

import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CheckSquare, ClipboardCheck } from 'lucide-react';
import { apiFetch, ApiClientError } from '@/lib/api';
import { formatDate } from '@/lib/format';
import { PortalGuard } from '@/components/PortalGuard';

interface PropertyRow {
  id: string;
  title: string;
  neighborhood: string;
  city: string;
}

interface DocumentRow {
  id: string;
  title: string;
  doc_type: string;
  created_at: string;
  property_title: string | null;
}

const DEFAULT_CHECKLIST = [
  { id: 'glazing', area: 'Windows, Acoustic Glazing & Balcony Doors', status: 'Pass' },
  { id: 'hvac', area: 'HVAC Cooling, Thermostats & Filter Cleanliness', status: 'Pass' },
  { id: 'plumbing', area: 'Bathrooms, Mixers, Pressure & Drainage', status: 'Pass' },
  { id: 'electrical', area: 'DB Panel, GFCI Outlets & Smart Locks', status: 'Pass' },
  { id: 'joinery', area: 'Cabinetry, Flooring & Appliance Inventory', status: 'Pass' },
];

export default function InspectionsPage() {
  const qc = useQueryClient();
  const [selectedPropertyId, setSelectedPropertyId] = useState('');
  const [unitCode, setUnitCode] = useState('Unit 402');
  const [inspectionType, setInspectionType] = useState('Move-In Readiness');
  const [items, setItems] = useState(DEFAULT_CHECKLIST);
  const [notes, setNotes] = useState('');
  const [banner, setBanner] = useState<{ tone: 'ok' | 'err'; text: string } | null>(null);

  const { data: properties = [] } = useQuery({
    queryKey: ['inspection-properties'],
    queryFn: () => apiFetch<PropertyRow[]>('/properties'),
  });

  const { data: docs = [] } = useQuery({
    queryKey: ['inspection-docs'],
    queryFn: () => apiFetch<DocumentRow[]>('/documents'),
  });

  const inspectionDocs = docs.filter((d) => d.doc_type === 'inspection_report');

  const submitMut = useMutation({
    mutationFn: () => {
      const targetProp =
        properties.find((p) => p.id === (selectedPropertyId || properties[0]?.id)) || properties[0];
      const reportLines = [
        `PROPERTYSPHERE ${inspectionType.toUpperCase()} REPORT`,
        `Property: ${targetProp ? targetProp.title : 'Portfolio Unit'} | Unit: ${unitCode}`,
        `Recorded: ${new Date().toISOString()}`,
        '--- Checklist ---',
        ...items.map((item) => `- ${item.area}: ${item.status}`),
        `Inspector Notes: ${notes || 'No defects noted.'}`,
      ].join('\n');

      return apiFetch('/documents', {
        method: 'POST',
        body: JSON.stringify({
          propertyId: targetProp?.id,
          docType: 'inspection_report',
          visibility: 'property_staff',
          title: `${targetProp?.title || 'Unit'} — ${unitCode} ${inspectionType}`,
          contentText: reportLines,
        }),
      });
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['inspection-docs'] });
      qc.invalidateQueries({ queryKey: ['documents'] });
      setNotes('');
      setBanner({
        tone: 'ok',
        text: 'Inspection report archived to the Protected Document Vault.',
      });
    },
    onError: (err) => {
      setBanner({
        tone: 'err',
        text: err instanceof ApiClientError ? err.message : 'Unable to save inspection report.',
      });
    },
  });

  const toggleItemStatus = (id: string, nextStatus: string) => {
    setItems((prev) => prev.map((it) => (it.id === id ? { ...it, status: nextStatus } : it)));
  };

  return (
    <PortalGuard allowedRoles={['owner', 'facility_manager', 'active_tenant', 'admin']}>
      <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8 space-y-8">
        <div className="border-b border-[#E5E0D8] pb-6">
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[#B87D2B]">
            Condition Audits
          </p>
          <h1 className="font-display mt-1 text-3xl font-bold text-[#0B1220] sm:text-4xl">
            Unit Inspections &amp; Handover Readiness
          </h1>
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

        <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              submitMut.mutate();
            }}
            className="lg:col-span-7 rounded-2xl border border-[#E5E0D8] bg-white p-6 space-y-5 shadow-xs"
          >
            <div className="flex items-center gap-2">
              <ClipboardCheck className="h-5 w-5 text-[#B87D2B]" />
              <h2 className="font-display text-2xl font-bold text-[#0B1220]">
                Record Room-by-Room Inspection
              </h2>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <select
                value={selectedPropertyId || properties[0]?.id || ''}
                onChange={(e) => setSelectedPropertyId(e.target.value)}
                className="rounded-lg border border-[#E5E0D8] bg-[#FAF8F4] px-3 py-2 text-sm"
              >
                {properties.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.title}
                  </option>
                ))}
              </select>
              <input
                type="text"
                required
                value={unitCode}
                onChange={(e) => setUnitCode(e.target.value)}
                placeholder="Unit Number"
                className="rounded-lg border border-[#E5E0D8] bg-[#FAF8F4] px-3 py-2 text-sm"
              />
              <select
                value={inspectionType}
                onChange={(e) => setInspectionType(e.target.value)}
                className="rounded-lg border border-[#E5E0D8] bg-[#FAF8F4] px-3 py-2 text-sm"
              >
                <option value="Move-In Readiness">Move-In Readiness</option>
                <option value="Periodic Audit">Periodic Audit</option>
                <option value="Move-Out Checkout">Move-Out Checkout</option>
              </select>
            </div>

            <div className="space-y-2.5">
              {items.map((item) => (
                <div
                  key={item.id}
                  className="flex flex-col justify-between gap-2 rounded-xl border border-[#F1EDE5] bg-[#FAF8F4] p-3 sm:flex-row sm:items-center"
                >
                  <span className="text-xs font-semibold text-[#0B1220]">{item.area}</span>
                  <div className="flex gap-1.5">
                    {['Pass', 'Attention', 'Fail'].map((opt) => (
                      <button
                        key={opt}
                        type="button"
                        onClick={() => toggleItemStatus(item.id, opt)}
                        className={`rounded-md px-2.5 py-1 text-xs font-semibold cursor-pointer ${
                          item.status === opt
                            ? opt === 'Pass'
                              ? 'bg-emerald-700 text-white'
                              : opt === 'Attention'
                                ? 'bg-amber-600 text-white'
                                : 'bg-red-700 text-white'
                            : 'border border-[#E5E0D8] bg-white text-[#475569]'
                        }`}
                      >
                        {opt}
                      </button>
                    ))}
                  </div>
                </div>
              ))}
            </div>

            <textarea
              rows={3}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Meter readings, key handover count, or snag remediation notes..."
              className="w-full rounded-lg border border-[#E5E0D8] px-3 py-2 text-sm"
            />

            <button
              type="submit"
              disabled={submitMut.isPending}
              className="w-full rounded-xl bg-[#0B1220] py-3 text-sm font-semibold text-[#D49B42] hover:bg-[#1E293B] cursor-pointer"
            >
              {submitMut.isPending ? 'Archiving Report...' : 'Archive Signed Inspection Report'}
            </button>
          </form>

          <div className="lg:col-span-5 rounded-2xl border border-[#E5E0D8] bg-white p-6 space-y-4 shadow-xs">
            <div className="flex items-center gap-2">
              <CheckSquare className="h-5 w-5 text-[#B87D2B]" />
              <h2 className="font-display text-2xl font-bold text-[#0B1220]">
                Recent Inspection Reports
              </h2>
            </div>
            <div className="space-y-3">
              {inspectionDocs.length === 0 ? (
                <p className="text-sm text-[#64748B]">No inspection reports recorded yet.</p>
              ) : (
                inspectionDocs.map((doc) => (
                  <div
                    key={doc.id}
                    className="rounded-xl border border-[#F1EDE5] bg-[#FAF8F4] p-4"
                  >
                    <div className="font-semibold text-sm text-[#0B1220]">{doc.title}</div>
                    <div className="mt-1 text-xs text-[#64748B]">
                      {doc.property_title || 'Portfolio Asset'} · {formatDate(doc.created_at)}
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      </div>
    </PortalGuard>
  );
}
