'use client';

import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Download, FileLock2, Plus } from 'lucide-react';
import { API_BASE, apiFetch, ApiClientError } from '@/lib/api';
import { formatDate } from '@/lib/format';
import { PortalGuard } from '@/components/PortalGuard';

interface DocumentRow {
  id: string;
  title: string;
  doc_type: string;
  visibility: string;
  size_bytes: number;
  property_title: string | null;
  created_at: string;
}

export default function DocumentsVaultPage() {
  const qc = useQueryClient();
  const [showUpload, setShowUpload] = useState(false);
  const [title, setTitle] = useState('');
  const [docType, setDocType] = useState('inspection_report');
  const [visibility, setVisibility] = useState('lease_parties');
  const [contentText, setContentText] = useState('');
  const [message, setMessage] = useState<string | null>(null);

  const { data: docs = [], isLoading } = useQuery({
    queryKey: ['documents'],
    queryFn: () => apiFetch<DocumentRow[]>('/documents'),
  });

  const uploadMut = useMutation({
    mutationFn: () =>
      apiFetch('/documents', {
        method: 'POST',
        body: JSON.stringify({ title, docType, visibility, contentText }),
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['documents'] });
      setShowUpload(false);
      setTitle('');
      setContentText('');
      setMessage('Document encrypted and vaulted.');
    },
    onError: (err) => setMessage(err instanceof ApiClientError ? err.message : 'Upload failed'),
  });

  const handleDownload = async (docId: string) => {
    try {
      const signed = await apiFetch<{ downloadUrl: string }>(`/documents/${docId}/signed-url`, {
        method: 'POST',
      });
      const baseOrigin = API_BASE.replace(/\/api\/v1$/, '');
      window.open(`${baseOrigin}${signed.downloadUrl}`, '_blank', 'noopener,noreferrer');
    } catch (err) {
      setMessage(err instanceof ApiClientError ? err.message : 'Download restricted');
    }
  };

  return (
    <PortalGuard>
      <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8 space-y-6">
        <div className="flex flex-col justify-between gap-4 border-b border-[#E5E0D8] pb-6 sm:flex-row sm:items-end">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[#B87D2B]">
              Protected Records
            </p>
            <h1 className="font-display mt-1 text-3xl font-bold text-[#0B1220] sm:text-4xl">
              Document Vault &amp; Agreements
            </h1>
          </div>
          <button
            type="button"
            onClick={() => setShowUpload((s) => !s)}
            className="inline-flex items-center gap-2 rounded-xl bg-[#0B1220] px-4 py-2.5 text-sm font-semibold text-white cursor-pointer"
          >
            <Plus className="h-4 w-4 text-[#D49B42]" /> Store New Document
          </button>
        </div>

        {message && (
          <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm font-medium text-amber-900">
            {message}
          </div>
        )}

        {showUpload && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              uploadMut.mutate();
            }}
            className="rounded-2xl border border-[#E5E0D8] bg-white p-6 space-y-4"
          >
            <h2 className="font-display text-2xl font-bold text-[#0B1220]">Upload Document Record</h2>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <input
                type="text"
                required
                minLength={3}
                placeholder="Document Title"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="rounded-lg border border-[#E5E0D8] px-3 py-2 text-sm"
              />
              <select
                value={docType}
                onChange={(e) => setDocType(e.target.value)}
                className="rounded-lg border border-[#E5E0D8] px-3 py-2 text-sm"
              >
                <option value="lease_agreement">Lease Agreement</option>
                <option value="inspection_report">Inspection Report</option>
                <option value="receipt">Receipt</option>
                <option value="insurance">Insurance Certificate</option>
                <option value="floorplan">Floorplan</option>
              </select>
              <select
                value={visibility}
                onChange={(e) => setVisibility(e.target.value)}
                className="rounded-lg border border-[#E5E0D8] px-3 py-2 text-sm"
              >
                <option value="lease_parties">Lease Parties</option>
                <option value="property_staff">Property Staff</option>
                <option value="private">Private (Owner Only)</option>
              </select>
            </div>
            <textarea
              rows={4}
              required
              minLength={5}
              placeholder="Document content / inspection summary..."
              value={contentText}
              onChange={(e) => setContentText(e.target.value)}
              className="w-full rounded-lg border border-[#E5E0D8] px-3 py-2 text-sm"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowUpload(false)}
                className="rounded-lg border border-[#E5E0D8] px-4 py-2 text-sm font-semibold"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="rounded-lg bg-[#0B1220] px-5 py-2 text-sm font-semibold text-white"
              >
                Save to Vault
              </button>
            </div>
          </form>
        )}

        {isLoading ? (
          <div className="h-40 animate-pulse rounded-2xl border border-[#E5E0D8] bg-white" />
        ) : (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {docs.map((d) => (
              <div
                key={d.id}
                className="flex items-center justify-between rounded-2xl border border-[#E5E0D8] bg-white p-5 shadow-xs"
              >
                <div className="flex items-start gap-3">
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#FAF8F4] text-[#B87D2B] border border-[#E5E0D8]">
                    <FileLock2 className="h-5 w-5" />
                  </div>
                  <div>
                    <div className="font-semibold text-[#0B1220]">{d.title}</div>
                    <div className="mt-0.5 text-xs text-[#64748B] capitalize">
                      {d.doc_type.replace('_', ' ')} · {d.visibility.replace('_', ' ')} ·{' '}
                      {formatDate(d.created_at)}
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => handleDownload(d.id)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#E5E0D8] px-3 py-2 text-xs font-semibold text-[#0B1220] hover:border-[#B87D2B] cursor-pointer"
                >
                  <Download className="h-3.5 w-3.5" /> Open
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </PortalGuard>
  );
}
