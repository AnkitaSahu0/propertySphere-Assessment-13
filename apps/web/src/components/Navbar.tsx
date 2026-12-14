'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { Building2, ChevronDown, LogOut, Menu, UserCircle2, X } from 'lucide-react';
import { useAuth } from '@/providers/AppProviders';
import { formatRoleLabel } from '@/lib/format';

const PUBLIC_NAV = [
  { href: '/', label: 'Home' },
  { href: '/listings', label: 'Residences' },
  { href: '/neighborhoods', label: 'Neighborhoods' },
  { href: '/calculator', label: 'Estimator' },
];

const PRIMARY_PORTAL_NAV = [
  { href: '/owner', label: 'Owner Portal', roles: ['owner', 'admin'] },
  { href: '/broker', label: 'Broker CRM', roles: ['broker', 'admin'] },
  { href: '/tenant', label: 'Tenant Hub', roles: ['prospective_tenant', 'active_tenant'] },
  { href: '/maintenance', label: 'Maintenance', roles: ['facility_manager'] },
];

const OPERATIONS_NAV = [
  { href: '/owner', label: 'Owner Portal', roles: ['owner', 'admin'] },
  { href: '/broker', label: 'Broker CRM', roles: ['broker', 'owner', 'admin'] },
  { href: '/tenant', label: 'Tenant Hub', roles: ['prospective_tenant', 'active_tenant', 'admin'] },
  { href: '/leases', label: 'Leases', roles: ['owner', 'broker', 'active_tenant', 'prospective_tenant', 'admin'] },
  { href: '/payments', label: 'Rent & Deposits', roles: ['owner', 'active_tenant', 'admin'] },
  { href: '/maintenance', label: 'Maintenance', roles: ['owner', 'active_tenant', 'facility_manager', 'admin'] },
  { href: '/inspections', label: 'Inspections', roles: ['owner', 'facility_manager', 'active_tenant', 'admin'] },
  { href: '/documents', label: 'Document Vault', roles: ['owner', 'broker', 'active_tenant', 'facility_manager', 'admin'] },
  { href: '/analytics', label: 'Analytics', roles: ['owner', 'broker', 'admin'] },
  { href: '/admin', label: 'Admin Console', roles: ['admin'] },
];

export function Navbar() {
  const pathname = usePathname();
  const router = useRouter();
  const { user, logout } = useAuth();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [opsOpen, setOpsOpen] = useState(false);

  const primaryPortals = user
    ? PRIMARY_PORTAL_NAV.filter((item) => item.roles.includes(user.role))
    : [];
  const opsItems = user
    ? OPERATIONS_NAV.filter((item) => item.roles.includes(user.role))
    : [];

  const handleLogout = async () => {
    await logout();
    setMenuOpen(false);
    setOpsOpen(false);
    setMobileOpen(false);
    router.push('/');
  };

  return (
    <header className="sticky top-0 z-40 border-b border-[#E5E0D8] bg-[#FAF8F4]/95 backdrop-blur-md">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="flex h-16 items-center justify-between gap-4">
          {/* Brand Mark */}
          <Link href="/" className="flex items-center gap-2.5 shrink-0 group">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#0B1220] text-[#D49B42] transition-transform group-hover:scale-105">
              <Building2 className="h-5 w-5" />
            </div>
            <div>
              <span className="font-display text-xl font-bold tracking-tight text-[#0B1220]">
                PropertySphere
              </span>
              <span className="hidden sm:block text-[10px] uppercase tracking-[0.2em] text-[#64748B]">
                Estates &amp; Lifecycle
              </span>
            </div>
          </Link>

          {/* Desktop Links */}
          <nav className="hidden lg:flex items-center gap-1">
            {PUBLIC_NAV.map((item) => {
              const active = pathname === item.href;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`px-3 py-1.5 rounded-md text-sm font-medium transition-colors whitespace-nowrap ${
                    active
                      ? 'bg-[#0B1220] text-[#FAF8F4]'
                      : 'text-[#334155] hover:bg-[#EFECE4] hover:text-[#0B1220]'
                  }`}
                >
                  {item.label}
                </Link>
              );
            })}

            {primaryPortals.map((item) => {
              const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`px-3 py-1.5 rounded-md text-sm font-medium transition-colors whitespace-nowrap ${
                    active
                      ? 'bg-[#0B1220] text-[#FAF8F4]'
                      : 'text-[#334155] hover:bg-[#EFECE4] hover:text-[#0B1220]'
                  }`}
                >
                  {item.label}
                </Link>
              );
            })}

            {user && opsItems.length > 0 && (
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setOpsOpen((o) => !o)}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-md text-sm font-medium text-[#334155] hover:bg-[#EFECE4] hover:text-[#0B1220] whitespace-nowrap cursor-pointer"
                >
                  Workspaces <ChevronDown className="h-3.5 w-3.5" />
                </button>
                {opsOpen && (
                  <div className="absolute left-0 mt-2 w-56 rounded-xl border border-[#E5E0D8] bg-white p-1.5 shadow-lg">
                    {opsItems.map((item) => (
                      <Link
                        key={item.href}
                        href={item.href}
                        onClick={() => setOpsOpen(false)}
                        className={`block rounded-lg px-3 py-2 text-sm font-medium ${
                          pathname === item.href
                            ? 'bg-[#0B1220] text-[#D49B42]'
                            : 'text-[#334155] hover:bg-[#FAF8F4]'
                        }`}
                      >
                        {item.label}
                      </Link>
                    ))}
                  </div>
                )}
              </div>
            )}
          </nav>

          {/* Auth Controls */}
          <div className="hidden lg:flex items-center gap-3 shrink-0">
            {user ? (
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setMenuOpen((o) => !o)}
                  className="flex items-center gap-2 rounded-lg border border-[#E5E0D8] bg-white px-3 py-1.5 text-left hover:border-[#B87D2B] transition-colors cursor-pointer"
                >
                  <UserCircle2 className="h-5 w-5 text-[#B87D2B]" />
                  <div className="leading-tight">
                    <div className="text-xs font-semibold text-[#0B1220]">{user.fullName}</div>
                    <div className="text-[11px] text-[#64748B]">{formatRoleLabel(user.role)}</div>
                  </div>
                  <ChevronDown className="h-4 w-4 text-[#64748B]" />
                </button>
                {menuOpen && (
                  <div className="absolute right-0 mt-2 w-56 rounded-xl border border-[#E5E0D8] bg-white p-2 shadow-lg">
                    <div className="px-3 py-2 border-b border-[#E5E0D8] mb-1">
                      <p className="text-xs font-medium text-[#64748B] truncate">{user.email}</p>
                    </div>
                    <button
                      type="button"
                      onClick={handleLogout}
                      className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-sm text-red-700 hover:bg-red-50 transition-colors cursor-pointer"
                    >
                      <LogOut className="h-4 w-4" />
                      Sign Out
                    </button>
                  </div>
                )}
              </div>
            ) : (
              <div className="flex items-center gap-2">
                <Link
                  href="/auth/login"
                  className="px-3.5 py-2 text-sm font-semibold text-[#0B1220] hover:text-[#B87D2B] transition-colors"
                >
                  Sign In
                </Link>
                <Link
                  href="/auth/register"
                  className="rounded-lg bg-[#0B1220] px-4 py-2 text-sm font-semibold text-[#FAF8F4] hover:bg-[#1E293B] transition-colors"
                >
                  Create Account
                </Link>
              </div>
            )}
          </div>

          {/* Mobile Menu Toggle */}
          <button
            type="button"
            aria-label="Toggle navigation menu"
            onClick={() => setMobileOpen((o) => !o)}
            className="lg:hidden rounded-lg border border-[#E5E0D8] bg-white p-2 text-[#0B1220]"
          >
            {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="lg:hidden border-t border-[#E5E0D8] bg-white px-4 py-4 space-y-1.5">
          {[...PUBLIC_NAV, ...opsItems].map((item) => {
            const active = pathname === item.href;
            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setMobileOpen(false)}
                className={`block rounded-lg px-3 py-2 text-sm font-medium ${
                  active ? 'bg-[#0B1220] text-white' : 'text-[#334155] hover:bg-[#FAF8F4]'
                }`}
              >
                {item.label}
              </Link>
            );
          })}
          <div className="pt-3 border-t border-[#E5E0D8]">
            {user ? (
              <div className="flex items-center justify-between">
                <div>
                  <div className="text-sm font-semibold text-[#0B1220]">{user.fullName}</div>
                  <div className="text-xs text-[#64748B]">{formatRoleLabel(user.role)}</div>
                </div>
                <button
                  type="button"
                  onClick={handleLogout}
                  className="rounded-lg bg-red-50 px-3 py-1.5 text-xs font-semibold text-red-700"
                >
                  Sign Out
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-2">
                <Link
                  href="/auth/login"
                  onClick={() => setMobileOpen(false)}
                  className="rounded-lg border border-[#E5E0D8] py-2 text-center text-sm font-semibold text-[#0B1220]"
                >
                  Sign In
                </Link>
                <Link
                  href="/auth/register"
                  onClick={() => setMobileOpen(false)}
                  className="rounded-lg bg-[#0B1220] py-2 text-center text-sm font-semibold text-white"
                >
                  Create Account
                </Link>
              </div>
            )}
          </div>
        </div>
      )}
    </header>
  );
}
