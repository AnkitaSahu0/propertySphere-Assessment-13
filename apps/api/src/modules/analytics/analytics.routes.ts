import { Router } from 'express';
import { z } from 'zod';
import { query } from '../../db/client.js';
import { authenticate, optionalAuthenticate, requireRole } from '../../middleware/auth.js';
import { callGeoSearch, callPortfolioAnalytics } from '../../services/analyticsClient.js';
import { sendSuccess } from '../../utils/response.js';

const router = Router();

const geoSearchQuerySchema = z.object({
  lat: z.coerce.number().min(-90).max(90).default(12.9716),
  lon: z.coerce.number().min(-180).max(180).default(77.5946),
  radiusKm: z.coerce.number().gt(0).max(500).default(25),
  city: z.string().optional(),
  propertyType: z.string().optional(),
  minRent: z.coerce.number().min(0).optional(),
  maxRent: z.coerce.number().positive().optional(),
  minBedrooms: z.coerce.number().int().min(0).optional(),
  amenities: z.string().optional(),
  onlyVacant: z.enum(['true', 'false']).optional(),
});

router.get('/portfolio', authenticate, requireRole('owner', 'broker', 'admin'), async (req, res, next) => {
  try {
    const u = req.user!;
    const propFilter =
      u.role === 'owner'
        ? 'WHERE p.owner_id = $1'
        : u.role === 'broker'
          ? 'WHERE p.broker_id = $1'
          : '';
    const params = u.role === 'admin' ? [] : [u.id];

    const propsRes = await query<{ id: string; valuation_estimate: string }>(
      `SELECT p.id, p.valuation_estimate FROM properties p ${propFilter}`,
      params
    );
    const propertyIds = propsRes.rows.map((p) => p.id);
    const declaredValuation = propsRes.rows.reduce((s, p) => s + Number(p.valuation_estimate || 0), 0);

    if (propertyIds.length === 0) {
      const empty = await callPortfolioAnalytics(
        {
          property_count: 0,
          declared_valuation: 0,
          units: [],
          rent_items: [],
          maintenance_items: [],
        },
        res.locals.requestId
      );
      return sendSuccess(res, empty);
    }

    const unitsRes = await query<{
      id: string;
      property_id: string;
      monthly_rent: string;
      area_sqft: number;
      occupancy_status: string;
    }>(
      `SELECT id, property_id, monthly_rent, area_sqft, occupancy_status
       FROM units WHERE property_id = ANY($1::uuid[])`,
      [propertyIds]
    );

    const rentRes = await query<{
      id: string;
      amount_due: string;
      amount_paid: string;
      late_fee: string;
      due_date: string;
      status: string;
    }>(
      `SELECT rs.id, rs.amount_due, rs.amount_paid, rs.late_fee, rs.due_date, rs.status
       FROM rent_schedules rs
       JOIN units un ON un.id = rs.unit_id
       WHERE un.property_id = ANY($1::uuid[])`,
      [propertyIds]
    );

    const maintRes = await query<{
      id: string;
      category: string;
      estimated_cost: string;
      actual_cost: string;
      status: string;
    }>(
      `SELECT id, category, estimated_cost, actual_cost, status
       FROM maintenance_requests
       WHERE property_id = ANY($1::uuid[])`,
      [propertyIds]
    );

    const nowMs = Date.now();
    const payload = {
      property_count: propertyIds.length,
      declared_valuation: declaredValuation,
      units: unitsRes.rows.map((un) => ({
        unit_id: un.id,
        property_id: un.property_id,
        monthly_rent: Number(un.monthly_rent),
        area_sqft: un.area_sqft,
        occupancy_status: un.occupancy_status,
      })),
      rent_items: rentRes.rows.map((r) => {
        const dueMs = new Date(`${String(r.due_date).slice(0, 10)}T00:00:00Z`).getTime();
        const daysOverdue =
          r.status === 'paid' || r.status === 'waived'
            ? 0
            : Math.max(0, Math.floor((nowMs - dueMs) / (1000 * 60 * 60 * 24)));
        return {
          schedule_id: r.id,
          amount_due: Number(r.amount_due),
          amount_paid: Number(r.amount_paid),
          late_fee: Number(r.late_fee),
          days_overdue: daysOverdue,
          status: r.status,
        };
      }),
      maintenance_items: maintRes.rows.map((m) => ({
        request_id: m.id,
        category: m.category,
        estimated_cost: Number(m.estimated_cost),
        actual_cost: Number(m.actual_cost),
        status: m.status,
      })),
    };

    const output = await callPortfolioAnalytics(payload, res.locals.requestId);
    return sendSuccess(res, output);
  } catch (err) {
    return next(err);
  }
});

router.get('/geo-search', optionalAuthenticate, async (req, res, next) => {
  try {
    const q = geoSearchQuerySchema.parse(req.query);

    const listingsRes = await query<{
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
      asking_rent: string;
      deposit_amount: string;
      available_from: string;
      unit_number: string;
      bedrooms: number;
      bathrooms: string;
      area_sqft: number;
      furnishing: string;
      occupancy_status: string;
      amenities: string[];
      image_urls: string[];
    }>(
      `SELECT l.id AS listing_id, l.property_id, l.unit_id,
              p.title, l.headline, p.property_type, p.neighborhood, p.city,
              p.latitude, p.longitude, l.asking_rent, l.deposit_amount, l.available_from,
              u.unit_number, u.bedrooms, u.bathrooms, u.area_sqft, u.furnishing,
              u.occupancy_status, p.amenities, p.image_urls
       FROM listings l
       JOIN units u ON u.id = l.unit_id
       JOIN properties p ON p.id = l.property_id
       WHERE l.status = 'active'`
    );

    const reqAmenities = q.amenities
      ? q.amenities.split(',').map((a) => a.trim()).filter(Boolean)
      : [];

    const geoOut = await callGeoSearch(
      {
        origin_lat: q.lat,
        origin_lon: q.lon,
        radius_km: q.radiusKm,
        city: q.city || null,
        property_type: q.propertyType || null,
        min_rent: q.minRent ?? null,
        max_rent: q.maxRent ?? null,
        min_bedrooms: q.minBedrooms ?? null,
        required_amenities: reqAmenities,
        only_vacant: q.onlyVacant !== 'false',
        items: listingsRes.rows.map((row) => ({
          ...row,
          asking_rent: Number(row.asking_rent),
          deposit_amount: Number(row.deposit_amount),
          available_from:
            (row.available_from as unknown) instanceof Date
              ? (row.available_from as unknown as Date).toISOString().slice(0, 10)
              : String(row.available_from).slice(0, 10),
          bathrooms: Number(row.bathrooms),
          amenities: Array.isArray(row.amenities) ? row.amenities : [],
          image_urls: Array.isArray(row.image_urls) ? row.image_urls : ['/images/prop-aurelia.jpg'],
        })),
      },
      res.locals.requestId
    );

    return sendSuccess(res, geoOut);
  } catch (err) {
    return next(err);
  }
});

export default router;
