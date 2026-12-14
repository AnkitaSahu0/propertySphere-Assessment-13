import React from 'react';
import Link from 'next/link';
import { Building2 } from 'lucide-react';

export function Footer() {
  return (
    <footer className="border-t border-[#1E293B] bg-[#0B1220] text-[#CBD5E1]">
      <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 gap-8 md:grid-cols-4">
          <div className="md:col-span-2">
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#182338] text-[#D49B42]">
                <Building2 className="h-5 w-5" />
              </div>
              <span className="font-display text-xl font-bold text-white">PropertySphere</span>
            </div>
            <p className="mt-4 max-w-md text-sm leading-relaxed text-[#94A3B8]">
              Unified residential and commercial portfolio operations — connecting verified property
              listings, guided site visits, underwriting, lease execution, rent ledgers, and facility
              care in one disciplined platform.
            </p>
          </div>
          <div>
            <h4 className="text-xs font-semibold uppercase tracking-[0.18em] text-[#D49B42]">
              Discovery &amp; Portals
            </h4>
            <ul className="mt-4 space-y-2.5 text-sm">
              <li><Link href="/listings" className="hover:text-white transition-colors">Browse Residences</Link></li>
              <li><Link href="/neighborhoods" className="hover:text-white transition-colors">Neighborhood Guides</Link></li>
              <li><Link href="/calculator" className="hover:text-white transition-colors">Yield &amp; Rent Estimator</Link></li>
              <li><Link href="/owner" className="hover:text-white transition-colors">Owner Portfolio</Link></li>
              <li><Link href="/broker" className="hover:text-white transition-colors">Broker CRM</Link></li>
            </ul>
          </div>
          <div>
            <h4 className="text-xs font-semibold uppercase tracking-[0.18em] text-[#D49B42]">
              Operations
            </h4>
            <ul className="mt-4 space-y-2.5 text-sm">
              <li><Link href="/leases" className="hover:text-white transition-colors">Lease Execution</Link></li>
              <li><Link href="/payments" className="hover:text-white transition-colors">Rent &amp; Deposits</Link></li>
              <li><Link href="/maintenance" className="hover:text-white transition-colors">Maintenance Desk</Link></li>
              <li><Link href="/inspections" className="hover:text-white transition-colors">Unit Inspections</Link></li>
              <li><Link href="/documents" className="hover:text-white transition-colors">Document Vault</Link></li>
            </ul>
          </div>
        </div>
        <div className="mt-10 flex flex-col items-start justify-between gap-4 border-t border-[#1E293B] pt-6 text-xs text-[#64748B] sm:flex-row sm:items-center">
          <p>© {new Date().getFullYear()} PropertySphere Estates &amp; Facility Operations.</p>
          <p>Sandbox payment &amp; signature records operate strictly for evaluation workflows.</p>
        </div>
      </div>
    </footer>
  );
}
