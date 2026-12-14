import { Router } from 'express';
import { v4 as uuidv4 } from 'uuid';
import { z } from 'zod';
import { query } from '../../db/client.js';
import { authenticate } from '../../middleware/auth.js';
import { dispatchNotification } from '../../services/integrations/notification.adapter.js';
import { ForbiddenError, NotFoundError } from '../../utils/errors.js';
import { sendSuccess } from '../../utils/response.js';

const router = Router();

const createVisitSchema = z.object({
  listingId: z.string().uuid(),
  scheduledAt: z.string().datetime(),
  feedback: z.string().max(500).optional(),
});

const updateVisitSchema = z.object({
  status: z.enum(['requested', 'confirmed', 'completed', 'cancelled', 'no_show']),
  feedback: z.string().max(1000).optional(),
});

router.post('/', authenticate, async (req, res, next) => {
  try {
    const input = createVisitSchema.parse(req.body);
    const listingRes = await query<{
      id: string;
      unit_id: string;
      property_id: string;
      broker_id: string | null;
      owner_id: string;
      title: string;
    }>(
      `SELECT l.id, l.unit_id, l.property_id, p.broker_id, p.owner_id, p.title
       FROM listings l
       JOIN properties p ON p.id = l.property_id
       WHERE l.id = $1`,
      [input.listingId]
    );
    const listing = listingRes.rows[0];
    if (!listing) throw new NotFoundError('Listing not found');

    const visitId = uuidv4();
    const inserted = await query(
      `INSERT INTO site_visits (
         id, listing_id, unit_id, property_id, prospect_id, broker_id, scheduled_at, status, feedback
       ) VALUES ($1,$2,$3,$4,$5,$6,$7,'requested',$8)
       RETURNING *`,
      [
        visitId,
        listing.id,
        listing.unit_id,
        listing.property_id,
        req.user!.id,
        listing.broker_id || listing.owner_id,
        input.scheduledAt,
        input.feedback || null,
      ]
    );

    await dispatchNotification({
      userId: listing.broker_id || listing.owner_id,
      title: 'Site Visit Requested',
      body: `${req.user!.fullName} requested a property tour at ${listing.title}.`,
      idempotencyKey: `visit-req-${visitId}`,
    });

    return sendSuccess(res, inserted.rows[0], 201);
  } catch (err) {
    return next(err);
  }
});

router.get('/', authenticate, async (req, res, next) => {
  try {
    const u = req.user!;
    let sql = `
      SELECT v.*, p.title AS property_title, p.neighborhood, u.unit_number,
             pr.full_name AS prospect_name, pr.email AS prospect_email,
             br.full_name AS broker_name
      FROM site_visits v
      JOIN properties p ON p.id = v.property_id
      JOIN units u ON u.id = v.unit_id
      JOIN users pr ON pr.id = v.prospect_id
      LEFT JOIN users br ON br.id = v.broker_id
    `;
    const params: unknown[] = [];

    if (u.role === 'owner') {
      sql += ' WHERE p.owner_id = $1';
      params.push(u.id);
    } else if (u.role === 'broker') {
      sql += ' WHERE (v.broker_id = $1 OR p.broker_id = $1)';
      params.push(u.id);
    } else if (u.role === 'prospective_tenant' || u.role === 'active_tenant') {
      sql += ' WHERE v.prospect_id = $1';
      params.push(u.id);
    } else if (u.role !== 'admin') {
      throw new ForbiddenError('Not authorized to view site visits');
    }

    sql += ' ORDER BY v.scheduled_at DESC';
    const result = await query(sql, params);
    return sendSuccess(res, result.rows);
  } catch (err) {
    return next(err);
  }
});

router.patch('/:id', authenticate, async (req, res, next) => {
  try {
    const input = updateVisitSchema.parse(req.body);
    const existingRes = await query<{
      id: string;
      prospect_id: string;
      broker_id: string | null;
      owner_id: string;
    }>(
      `SELECT v.id, v.prospect_id, v.broker_id, p.owner_id
       FROM site_visits v
       JOIN properties p ON p.id = v.property_id
       WHERE v.id = $1`,
      [req.params.id]
    );
    const existing = existingRes.rows[0];
    if (!existing) throw new NotFoundError('Site visit not found');

    const u = req.user!;
    const isStaff = u.role === 'admin' || existing.owner_id === u.id || existing.broker_id === u.id;
    const isProspectCancel = existing.prospect_id === u.id && input.status === 'cancelled';
    if (!isStaff && !isProspectCancel) {
      throw new ForbiddenError('Not authorized to modify this site visit');
    }

    const updated = await query(
      `UPDATE site_visits
       SET status = $2, feedback = COALESCE($3, feedback), updated_at = NOW()
       WHERE id = $1
       RETURNING *`,
      [existing.id, input.status, input.feedback || null]
    );
    return sendSuccess(res, updated.rows[0]);
  } catch (err) {
    return next(err);
  }
});

export default router;
