export function formatInr(amount: number | string | null | undefined): string {
  const num = Number(amount ?? 0);
  if (Number.isNaN(num)) return '₹0';
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(num);
}

export function formatDate(value: string | null | undefined): string {
  if (!value) return '—';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return String(value).slice(0, 10);
  return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
}

export function formatRoleLabel(role: string): string {
  const map: Record<string, string> = {
    owner: 'Property Owner',
    broker: 'Broker',
    prospective_tenant: 'Prospective Tenant',
    active_tenant: 'Active Tenant',
    facility_manager: 'Facility Manager',
    admin: 'Administrator',
  };
  return map[role] || role;
}

export function formatPropertyType(type: string): string {
  const map: Record<string, string> = {
    apartment_complex: 'Apartment Residence',
    villa: 'Private Villa',
    townhouse: 'Townhouse',
    commercial: 'Commercial Suite',
    studio_loft: 'Design Loft',
    penthouse: 'Penthouse',
  };
  return map[type] || type;
}
