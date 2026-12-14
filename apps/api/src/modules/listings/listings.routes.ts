import { Router } from 'express';
import { v4 as uuidv4 } from 'uuid';
import { z } from 'zod';
import { query, withTransaction } from '../../db/client.js';
import { authenticate, optionalAuthenticate, requireRole } from '../../middleware/auth.js';
import { recordAuditLog } from '../../services/audit.service.js';
import { ForbiddenError, NotFoundError } from '../../utils/errors.js';
import { sendSuccess } from '../../utils/response.js';

const router = Router();

const createListingSchema = z.object({
  unitId: z.string().uuid(),
  headline: z.string().min(5).max(160),
  summary: z.string().min(10).max(1500),
  askingRent: z.number().positive(),
  depositAmount: z.number().min(0),
  availableFrom: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  minLeaseMonths: z.number().int().min(1).max(60).default(11),
  status: z.enum(['draft', 'active']).default('active'),
});

const updateListingSchema = z.object({
  headline: z.string().min(5).max(160).optional(),
  summary: z.string().min(10).max(1500).optional(),
  askingRent: z.number().positive().optional(),
  status: z.enum(['draft', 'active', 'paused', 'leased', 'archived']).optional(),
  reason: z.string().max(300).optional(),
});

// Public / Authenticated listing search with pagination & rich property/unit metadata
router.get('/', optionalAuthenticate, async (req, res, next) => {
  try {
    const page = Math.max(1, Number(req.query.page || 1));
    const limit = Math.min(50, Math.max(1, Number(req.query.limit || 12)));
    const offset = (page - 1) * limit;

    const city = typeof req.query.city === 'string' && req.query.city.trim() ? req.query.city.trim() : null;
    const propertyType =
      typeof req.query.propertyType === 'string' && req.query.propertyType.trim()
        ? req.query.propertyType.trim()
        : null;
    const minRent = req.query.minRent ? Number(req.query.minRent) : null;
    const maxRent = req.query.maxRent ? Number(req.query.maxRent) : null;
    const minBedrooms = req.query.minBedrooms ? Number(req.query.minBedrooms) : null;
    const search = typeof req.query.q === 'string' && req.query.q.trim() ? req.query.q.trim() : null;
    const includeAllStatuses = req.query.all === 'true' && req.user && ['owner', 'broker', 'admin'].includes(req.user.role);

    const conditions: string[] = [];
    const params: unknown[] = [];

    if (!includeAllStatuses) {
      conditions.push(`l.status = 'active'`);
    }
    if (city) {
      params.push(city);
      conditions.push(`LOWER(p.city) = LOWER($${params.length})`);
    }
    if (propertyType) {
      params.push(propertyType);
      conditions.push(`p.property_type = $${params.length}`);
    }
    if (minRent !== null && !Number.isNaN(minRent)) {
      params.push(minRent);
      conditions.push(`l.asking_rent >= $${params.length}`);
    }
    if (maxRent !== null && !Number.isNaN(maxRent)) {
      params.push(maxRent);
      conditions.push(`l.asking_rent <= $${params.length}`);
    }
    if (minBedrooms !== null && !Number.isNaN(minBedrooms)) {
      params.push(minBedrooms);
      conditions.push(`u.bedrooms >= $${params.length}`);
    }
    if (search) {
      params.push(`%${search}%`);
      conditions.push(
        `(p.title ILIKE $${params.length} OR p.neighborhood ILIKE $${params.length} OR p.city ILIKE $${params.length} OR l.headline ILIKE $${params.length})`
      );
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

    const countRes = await query<{ total: string }>(
      `SELECT COUNT(*)::text AS total
       FROM listings l
       JOIN units u ON u.id = l.unit_id
       JOIN properties p ON p.id = l.property_id
       ${whereClause}`,
      params
    );
    const total = Number(countRes.rows[0]?.total || 0);

    const rowsRes = await query(
      `SELECT l.id, l.unit_id, l.property_id, l.headline, l.summary, l.asking_rent, l.deposit_amount,
              l.available_from, l.min_lease_months, l.status, l.published_at, l.created_at,
              u.unit_number, u.floor, u.bedrooms, u.bathrooms, u.area_sqft, u.furnishing,
              u.occupancy_status, u.features,
              p.title AS property_title, p.slug AS property_slug, p.property_type,
              p.address_line, p.neighborhood, p.city, p.state, p.postal_code,
              p.latitude, p.longitude, p.amenities, p.image_urls, p.description AS property_description,
              b.full_name AS broker_name, b.email AS broker_email
       FROM listings l
       JOIN units u ON u.id = l.unit_id
       JOIN properties p ON p.id = l.property_id
       LEFT JOIN users b ON b.id = p.broker_id
       ${whereClause}
       ORDER BY l.published_at DESC NULLS LAST, l.created_at DESC
       LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
      [...params, limit, offset]
    );

    return sendSuccess(res, rowsRes.rows, 200, {
      page,
      limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    });
  } catch (err) {
    return next(err);
  }
});

router.get('/:id', optionalAuthenticate, async (req, res, next) => {
  try {
    const resListing = await query(
      `SELECT l.*,
              u.unit_number, u.floor, u.bedrooms, u.bathrooms, u.area_sqft, u.furnishing,
              u.occupancy_status, u.features, u.monthly_rent AS unit_base_rent,
              p.title AS property_title, p.slug AS property_slug, p.property_type,
              p.address_line, p.neighborhood, p.city, p.state, p.postal_code,
              p.latitude, p.longitude, p.year_built, p.total_floors, p.amenities, p.image_urls,
              p.description AS property_description, p.owner_id, p.broker_id,
              o.full_name AS owner_name, b.full_name AS broker_name, b.email AS broker_email, b.phone AS broker_phone
       FROM listings l
       JOIN units u ON u.id = l.unit_id
       JOIN properties p ON p.id = l.property_id
       JOIN users o ON o.id = p.owner_id
       LEFT JOIN users b ON b.id = p.broker_id
       WHERE l.id = $1`,
      [req.params.id]
    );
    const listing = resListing.rows[0];
    if (!listing) throw new NotFoundError('Listing not found');

    const historyRes = await query(
      `SELECT lh.*, u.full_name AS changed_by_name
       FROM listing_history lh
       LEFT JOIN users u ON u.id = lh.changed_by
       WHERE lh.listing_id = $1
       ORDER BY lh.created_at DESC`,
      [req.params.id]
    );

    return sendSuccess(res, { ...listing, history: historyRes.rows });
  } catch (err) {
    return next(err);
  }
});

router.post('/', authenticate, requireRole('owner', 'broker', 'admin'), async (req, res, next) => {
  try {
    const input = createListingSchema.parse(req.body);

    const unitRes = await query<{ id: string; property_id: string; owner_id: string; broker_id: string | null }>(
      `SELECT u.id, u.property_id, p.owner_id, p.broker_id
       FROM units u
       JOIN properties p ON p.id = u.property_id
       WHERE u.id = $1`,
      [input.unitId]
    );
    const unit = unitRes.rows[0];
    if (!unit) throw new NotFoundError('Unit not found');

    const user = req.user!;
    const allowed = user.role === 'admin' || unit.owner_id === user.id || unit.broker_id === user.id;
    if (!allowed) throw new ForbiddenError('Not authorized to publish a listing for this unit');

    const listing = await withTransaction(async (tx) => {
      const listingId = uuidv4();
      const ins = await tx.query(
        `INSERT INTO listings (
           id, unit_id, property_id, created_by, headline, summary,
           asking_rent, deposit_amount, available_from, min_lease_months, status, published_at
         ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11, CASE WHEN $11 = 'active' THEN NOW() ELSE NULL END)
         RETURNING *`,
        [
          listingId,
          unit.id,
          unit.property_id,
          user.id,
          input.headline,
          input.summary,
          input.askingRent,
          input.depositAmount,
          input.availableFrom,
          input.minLeaseMonths,
          input.status,
        ]
      );

      await tx.query(
        `INSERT INTO listing_history (id, listing_id, changed_by, previous_status, new_status, previous_rent, new_rent, reason)
         VALUES ($1, $2, $3, NULL, $4, NULL, $5, 'Listing created')`,
        [uuidv4(), listingId, user.id, input.status, input.askingRent]
      );

      await recordAuditLog(
        {
          actorId: user.id,
          actorRole: user.role,
          action: 'listing.created',
          entityType: 'listing',
          entityId: listingId,
          requestId: res.locals.requestId,
        },
        tx
      );

      return ins.rows[0];
    });

    return sendSuccess(res, listing, 201);
  } catch (err) {
    return next(err);
  }
});

router.patch('/:id', authenticate, requireRole('owner', 'broker', 'admin'), async (req, res, next) => {
  try {
    const input = updateListingSchema.parse(req.body);
    const existingRes = await query<{
      id: string;
      status: string;
      asking_rent: string;
      headline: string;
      summary: string;
      owner_id: string;
      broker_id: string | null;
    }>(
      `SELECT l.*, p.owner_id, p.broker_id
       FROM listings l
       JOIN properties p ON p.id = l.property_id
       WHERE l.id = $1`,
      [req.params.id]
    );
    const existing = existingRes.rows[0];
    if (!existing) throw new NotFoundError('Listing not found');

    const user = req.user!;
    const allowed = user.role === 'admin' || existing.owner_id === user.id || existing.broker_id === user.id;
    if (!allowed) throw new ForbiddenError('Not authorized to modify this listing');

    const updated = await withTransaction(async (tx) => {
      const nextStatus = input.status ?? existing.status;
      const nextRent = input.askingRent ?? Number(existing.asking_rent);

      const upd = await tx.query(
        `UPDATE listings
         SET headline = $2,
             summary = $3,
             asking_rent = $4,
             status = $5,
             published_at = CASE WHEN $5 = 'active' AND published_at IS NULL THEN NOW() ELSE published_at END,
             updated_at = NOW()
         WHERE id = $1
         RETURNING *`,
        [
          existing.id,
          input.headline ?? existing.headline,
          input.summary ?? existing.summary,
          nextRent,
          nextStatus,
        ]
      );

      await tx.query(
        `INSERT INTO listing_history (id, listing_id, changed_by, previous_status, new_status, previous_rent, new_rent, reason)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
        [
          uuidv4(),
          existing.id,
          user.id,
          existing.status,
          nextStatus,
          Number(existing.asking_rent),
          nextRent,
          input.reason || 'Listing updated',
        ]
      );

      return upd.rows[0];
    });

    return sendSuccess(res, updated);
  } catch (err) {
    return next(err);
  }
});

export default router;
