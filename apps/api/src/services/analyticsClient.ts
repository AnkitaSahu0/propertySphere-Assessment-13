import { env } from '../config/env.js';
import { logger } from '../utils/logger.js';

export interface PortfolioAnalyticsInput {
  property_count: number;
  declared_valuation: number;
  assumed_cap_rate?: number;
  assumed_opex_ratio?: number;
  assumed_grm?: number;
  units: Array<{
    unit_id: string;
    property_id: string;
    monthly_rent: number;
    area_sqft: number;
    occupancy_status: string;
  }>;
  rent_items: Array<{
    schedule_id: string;
    amount_due: number;
    amount_paid: number;
    late_fee: number;
    days_overdue: number;
    status: string;
  }>;
  maintenance_items: Array<{
    request_id: string;
    category: string;
    estimated_cost: number;
    actual_cost: number;
    status: string;
  }>;
}

export interface GeoSearchInput {
  origin_lat: number;
  origin_lon: number;
  radius_km: number;
  city?: string | null;
  property_type?: string | null;
  min_rent?: number | null;
  max_rent?: number | null;
  min_bedrooms?: number | null;
  required_amenities?: string[];
  only_vacant?: boolean;
  items: Array<{
    listing_id: string;
    property_id: string;
    unit_id: string;
    title: string;
    headline: string;
    property_type: string;
    neighborhood: string;
    city: string;
    latitude: number;
    longitude: number;
    asking_rent: number;
    deposit_amount?: number;
    available_from?: string;
    unit_number?: string;
    bedrooms: number;
    bathrooms?: number;
    area_sqft: number;
    furnishing?: string;
    occupancy_status: string;
    amenities: string[];
    image_urls?: string[];
  }>;
}

async function fetchWithTimeout(url: string, options: RequestInit, timeoutMs = 2500): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

export async function callPortfolioAnalytics(
  payload: PortfolioAnalyticsInput,
  requestId?: string
): Promise<{ engine: 'fastapi' | 'api-fallback'; result: Record<string, unknown> }> {
  try {
    const res = await fetchWithTimeout(`${env.analyticsUrl}/api/v1/analytics/portfolio`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(requestId ? { 'X-Request-Id': requestId } : {}),
      },
      body: JSON.stringify(payload),
    });
    if (res.ok) {
      const data = (await res.json()) as Record<string, unknown>;
      return { engine: 'fastapi', result: data };
    }
    logger.warn({ status: res.status }, 'FastAPI portfolio analytics returned non-200; using fallback');
  } catch (err) {
    logger.warn({ err: (err as Error).message }, 'FastAPI analytics unreachable; using deterministic fallback');
  }

  // Deterministic fallback when Python service is offline
  const totalUnits = payload.units.length;
  const occupiedUnits = payload.units.filter((u) => u.occupancy_status === 'occupied').length;
  const vacantUnits = payload.units.filter((u) => u.occupancy_status === 'vacant').length;
  const reservedUnits = payload.units.filter((u) => u.occupancy_status === 'reserved').length;
  const maintenanceUnits = payload.units.filter((u) => u.occupancy_status === 'maintenance').length;
  const monthlyPotential = payload.units.reduce((s, u) => s + u.monthly_rent, 0);
  const monthlyOccupied = payload.units
    .filter((u) => u.occupancy_status === 'occupied')
    .reduce((s, u) => s + u.monthly_rent, 0);
  const annualizedGross = monthlyOccupied * 12;
  const totalMaint = payload.maintenance_items.reduce(
    (s, m) => s + (m.actual_cost > 0 ? m.actual_cost : m.estimated_cost),
    0
  );
  const maintByCat: Record<string, number> = {};
  for (const m of payload.maintenance_items) {
    maintByCat[m.category] = (maintByCat[m.category] || 0) + (m.actual_cost > 0 ? m.actual_cost : m.estimated_cost);
  }

  let currentDue = 0;
  let d1 = 0;
  let d31 = 0;
  let d60 = 0;
  let totalBilled = 0;
  for (const r of payload.rent_items) {
    const totalOblig = r.amount_due + r.late_fee;
    totalBilled += totalOblig;
    const unpaid = Math.max(0, totalOblig - r.amount_paid);
    if (unpaid <= 0 || r.status === 'paid' || r.status === 'waived') continue;
    if (r.days_overdue === 0) currentDue += unpaid;
    else if (r.days_overdue <= 30) d1 += unpaid;
    else if (r.days_overdue <= 60) d31 += unpaid;
    else d60 += unpaid;
  }
  const totalArrears = d1 + d31 + d60;
  const capRate = payload.assumed_cap_rate ?? 0.065;
  const opexRatio = payload.assumed_opex_ratio ?? 0.18;
  const grm = payload.assumed_grm ?? 16.0;
  const baseRent = annualizedGross > 0 ? annualizedGross : monthlyPotential * 12;
  const noi = Math.max(0, baseRent - Math.max(baseRent * opexRatio, totalMaint));
  const incomeCap = noi > 0 ? Math.round((noi / capRate) * 100) / 100 : 0;
  const grmVal = Math.round(baseRent * grm * 100) / 100;
  const blended = Math.round((incomeCap * 0.6 + grmVal * 0.4) * 100) / 100;
  const basis = payload.declared_valuation > 0 ? payload.declared_valuation : blended;

  return {
    engine: 'api-fallback',
    result: {
      property_count: payload.property_count,
      total_units: totalUnits,
      occupied_units: occupiedUnits,
      vacant_units: vacantUnits,
      reserved_units: reservedUnits,
      maintenance_units: maintenanceUnits,
      physical_occupancy_pct: totalUnits ? Math.round((occupiedUnits / totalUnits) * 10000) / 100 : 0,
      economic_occupancy_pct: monthlyPotential ? Math.round((monthlyOccupied / monthlyPotential) * 10000) / 100 : 0,
      monthly_potential_rent: monthlyPotential,
      monthly_occupied_rent: monthlyOccupied,
      annualized_gross_rent: annualizedGross,
      gross_rental_yield_pct: basis ? Math.round((annualizedGross / basis) * 10000) / 100 : 0,
      net_rental_yield_pct: basis ? Math.round((noi / basis) * 10000) / 100 : 0,
      total_maintenance_cost: totalMaint,
      maintenance_to_rent_ratio_pct: annualizedGross ? Math.round((totalMaint / annualizedGross) * 10000) / 100 : 0,
      maintenance_by_category: maintByCat,
      arrears: {
        current_due: currentDue,
        days_1_to_30: d1,
        days_31_to_60: d31,
        days_60_plus: d60,
        total_arrears: totalArrears,
        arrears_ratio_pct: totalBilled ? Math.round((totalArrears / totalBilled) * 10000) / 100 : 0,
      },
      valuation: {
        income_cap_valuation: incomeCap,
        grm_valuation: grmVal,
        blended_valuation: blended,
        valuation_low: Math.round(blended * 0.92 * 100) / 100,
        valuation_high: Math.round(blended * 1.08 * 100) / 100,
        estimated_annual_noi: noi,
        assumptions: {
          cap_rate: `${(capRate * 100).toFixed(2)}% capitalization rate`,
          opex_ratio: `${(opexRatio * 100).toFixed(1)}% baseline operating expense ratio`,
          grm: `${grm.toFixed(1)}x Gross Rent Multiplier`,
          blending: '60% Income Capitalization + 40% Gross Rent Multiplier, +/- 8% band',
        },
      },
    },
  };
}

function haversineKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371.0088;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((lat1 * Math.PI) / 180) * Math.cos((lat2 * Math.PI) / 180) * Math.sin(dLon / 2) ** 2;
  return Math.round(R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(Math.max(0, 1 - a))) * 1000) / 1000;
}

export async function callGeoSearch(
  payload: GeoSearchInput,
  requestId?: string
): Promise<{ engine: 'fastapi' | 'api-fallback'; result: Record<string, unknown> }> {
  try {
    const res = await fetchWithTimeout(`${env.analyticsUrl}/api/v1/geo/search`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(requestId ? { 'X-Request-Id': requestId } : {}),
      },
      body: JSON.stringify(payload),
    });
    if (res.ok) {
      const data = (await res.json()) as Record<string, unknown>;
      return { engine: 'fastapi', result: data };
    }
  } catch (err) {
    logger.warn({ err: (err as Error).message }, 'FastAPI geo search unreachable; using Haversine fallback');
  }

  const reqAmens = new Set((payload.required_amenities || []).map((a) => a.toLowerCase()));
  const hits = payload.items
    .filter((item) => {
      if (payload.only_vacant && item.occupancy_status !== 'vacant') return false;
      if (payload.city && item.city.toLowerCase() !== payload.city.toLowerCase()) return false;
      if (payload.property_type && item.property_type !== payload.property_type) return false;
      if (payload.min_rent != null && item.asking_rent < payload.min_rent) return false;
      if (payload.max_rent != null && item.asking_rent > payload.max_rent) return false;
      if (payload.min_bedrooms != null && item.bedrooms < payload.min_bedrooms) return false;
      if (reqAmens.size > 0) {
        const has = new Set(item.amenities.map((a) => a.toLowerCase()));
        for (const reqA of reqAmens) if (!has.has(reqA)) return false;
      }
      return true;
    })
    .map((item) => {
      const distance_km = haversineKm(payload.origin_lat, payload.origin_lon, item.latitude, item.longitude);
      return {
        ...item,
        distance_km,
        rent_per_sqft: Math.round((item.asking_rent / item.area_sqft) * 100) / 100,
      };
    })
    .filter((h) => h.distance_km <= payload.radius_km)
    .sort((a, b) => a.distance_km - b.distance_km || a.asking_rent - b.asking_rent);

  return {
    engine: 'api-fallback',
    result: {
      total_matched: hits.length,
      approximation_method: 'WGS84 Haversine great-circle distance (R=6371.0088 km)',
      hits,
      area_analytics: [],
    },
  };
}
