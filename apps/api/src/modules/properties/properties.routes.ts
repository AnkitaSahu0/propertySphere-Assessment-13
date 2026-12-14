import { Router } from 'express';
import { v4 as uuidv4 } from 'uuid';
import { z } from 'zod';
import { query } from '../../db/client.js';
import { authenticate, requireRole } from '../../middleware/auth.js';
import { recordAuditLog } from '../../services/audit.service.js';
import { geocodeAddress } from '../../services/integrations/maps.adapter.js';
import { ForbiddenError, NotFoundError } from '../../utils/errors.js';
import { sendSuccess } from '../../utils/response.js';

const router = Router();

const createPropertySchema = z.object({
  title: z.string().min(3).max(160),
  propertyType: z.enum(['apartment_complex', 'villa', 'townhouse', 'commercial', 'studio_loft', 'penthouse']),
  addressLine: z.string().min(4).max(200),
  neighborhood: z.string().min(2).max(100),
  city: z.string().min(2).max(100),
  state: z.string().min(2).max(100),
  postalCode: z.string().min(3).max(20),
  latitude: z.number().min(-90).max(90).optional(),
  longitude: z.number().min(-180).max(180).optional(),
  yearBuilt: z.number().int().min(1900).max(2035).optional(),
  totalFloors: z.number().int().min(1).max(150).default(1),
  amenities: z.array(z.string()).default([]),
  description: z.string().min(10).max(2000),
  valuationEstimate: z.number().min(0).default(0),
  brokerId: z.string().uuid().optional(),
  facilityManagerId: z.string().uuid().optional(),
});

const createUnitSchema = z.object({
  unitNumber: z.string().min(1).max(30),
  floor: z.number().int().min(0).max(150).default(1),
  bedrooms: z.number().int().min(0).max(20),
  bathrooms: z.number().min(1).max(20),
  areaSqft: z.number().int().min(100).max(50000),
  monthlyRent: z.number().positive(),
  securityDeposit: z.number().min(0),
  furnishing: z.enum(['unfurnished', 'semi_furnished', 'fully_furnished']).default('semi_furnished'),
  features: z.array(z.string()).default([]),
});

router.get('/', authenticate, async (req, res, next) => {
  try {
    const user = req.user!;
    let sql = `
      SELECT p.*,
             u_owner.full_name AS owner_name,
             u_broker.full_name AS broker_name,
             (SELECT COUNT(*)::int FROM units un WHERE un.property_id = p.id) AS total_units,
             (SELECT COUNT(*)::int FROM units un WHERE un.property_id = p.id AND un.occupancy_status = 'occupied') AS occupied_units
      FROM properties p
      LEFT JOIN users u_owner ON u_owner.id = p.owner_id
      LEFT JOIN users u_broker ON u_broker.id = p.broker_id
    `;
    const params: unknown[] = [];

    if (user.role === 'owner') {
      sql += ' WHERE p.owner_id = $1';
      params.push(user.id);
    } else if (user.role === 'broker') {
      sql += ' WHERE p.broker_id = $1';
      params.push(user.id);
    } else if (user.role === 'facility_manager') {
      sql += ' WHERE p.facility_manager_id = $1';
      params.push(user.id);
    } else if (user.role === 'active_tenant' || user.role === 'prospective_tenant') {
      sql += ` WHERE EXISTS (
        SELECT 1 FROM leases l WHERE l.property_id = p.id AND l.tenant_id = $1
      )`;
      params.push(user.id);
    }

    sql += ' ORDER BY p.created_at DESC';
    const result = await query(sql, params);
    return sendSuccess(res, result.rows);
  } catch (err) {
    return next(err);
  }
});

router.post('/', authenticate, requireRole('owner', 'admin'), async (req, res, next) => {
  try {
    const input = createPropertySchema.parse(req.body);
    const ownerId = req.user!.id;
    const id = uuidv4();
    const slugBase = `${input.title}-${input.neighborhood}`
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '');
    const slug = `${slugBase}-${id.slice(0, 6)}`;

    let lat = input.latitude;
    let lon = input.longitude;
    if (lat === undefined || lon === undefined) {
      const geo = await geocodeAddress(input.addressLine, input.city);
      lat = geo.latitude;
      lon = geo.longitude;
    }

    const resInsert = await query(
      `INSERT INTO properties (
         id, owner_id, broker_id, facility_manager_id, title, slug, property_type,
         address_line, neighborhood, city, state, postal_code, latitude, longitude,
         year_built, total_floors, amenities, image_urls, description, valuation_estimate
       ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17::jsonb,$18::jsonb,$19,$20)
       RETURNING *`,
      [
        id,
        ownerId,
        input.brokerId || null,
        input.facilityManagerId || null,
        input.title,
        slug,
        input.propertyType,
        input.addressLine,
        input.neighborhood,
        input.city,
        input.state,
        input.postalCode,
        lat,
        lon,
        input.yearBuilt || null,
        input.totalFloors,
        JSON.stringify(input.amenities),
        JSON.stringify(['/images/prop-aurelia.jpg', '/images/prop-interior.jpg']),
        input.description,
        input.valuationEstimate,
      ]
    );

    await recordAuditLog({
      actorId: ownerId,
      actorRole: req.user!.role,
      action: 'property.created',
      entityType: 'property',
      entityId: id,
      requestId: res.locals.requestId,
    });

    return sendSuccess(res, resInsert.rows[0], 201);
  } catch (err) {
    return next(err);
  }
});

router.get('/:id', authenticate, async (req, res, next) => {
  try {
    const propRes = await query<{ id: string; owner_id: string; broker_id: string | null; facility_manager_id: string | null }>(
      'SELECT * FROM properties WHERE id = $1',
      [req.params.id]
    );
    const prop = propRes.rows[0];
    if (!prop) throw new NotFoundError('Property not found');

    const u = req.user!;
    const allowed =
      u.role === 'admin' ||
      prop.owner_id === u.id ||
      prop.broker_id === u.id ||
      prop.facility_manager_id === u.id;

    if (!allowed) {
      throw new ForbiddenError('You do not have access to this property management record');
    }

    const unitsRes = await query('SELECT * FROM units WHERE property_id = $1 ORDER BY floor, unit_number', [prop.id]);
    return sendSuccess(res, { ...prop, units: unitsRes.rows });
  } catch (err) {
    return next(err);
  }
});

router.get('/:id/units', authenticate, async (req, res, next) => {
  try {
    const propRes = await query<{ id: string; owner_id: string; broker_id: string | null; facility_manager_id: string | null }>(
      'SELECT id, owner_id, broker_id, facility_manager_id FROM properties WHERE id = $1',
      [req.params.id]
    );
    const prop = propRes.rows[0];
    if (!prop) throw new NotFoundError('Property not found');

    const u = req.user!;
    const allowed =
      u.role === 'admin' ||
      prop.owner_id === u.id ||
      prop.broker_id === u.id ||
      prop.facility_manager_id === u.id;
    if (!allowed) throw new ForbiddenError('Forbidden');

    const unitsRes = await query('SELECT * FROM units WHERE property_id = $1 ORDER BY floor, unit_number', [prop.id]);
    return sendSuccess(res, unitsRes.rows);
  } catch (err) {
    return next(err);
  }
});

router.post('/:id/units', authenticate, requireRole('owner', 'admin'), async (req, res, next) => {
  try {
    const propRes = await query<{ id: string; owner_id: string }>('SELECT id, owner_id FROM properties WHERE id = $1', [
      req.params.id,
    ]);
    const prop = propRes.rows[0];
    if (!prop) throw new NotFoundError('Property not found');
    if (req.user!.role !== 'admin' && prop.owner_id !== req.user!.id) {
      throw new ForbiddenError('Only the property owner or an administrator can add units');
    }

    const input = createUnitSchema.parse(req.body);
    const unitId = uuidv4();
    const inserted = await query(
      `INSERT INTO units (
         id, property_id, unit_number, floor, bedrooms, bathrooms, area_sqft,
         monthly_rent, security_deposit, furnishing, occupancy_status, features
       ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,'vacant',$11::jsonb)
       RETURNING *`,
      [
        unitId,
        prop.id,
        input.unitNumber,
        input.floor,
        input.bedrooms,
        input.bathrooms,
        input.areaSqft,
        input.monthlyRent,
        input.securityDeposit,
        input.furnishing,
        JSON.stringify(input.features),
      ]
    );

    await recordAuditLog({
      actorId: req.user!.id,
      actorRole: req.user!.role,
      action: 'unit.created',
      entityType: 'unit',
      entityId: unitId,
      requestId: res.locals.requestId,
      metadata: { propertyId: prop.id, unitNumber: input.unitNumber },
    });

    return sendSuccess(res, inserted.rows[0], 201);
  } catch (err) {
    return next(err);
  }
});

export default router;
