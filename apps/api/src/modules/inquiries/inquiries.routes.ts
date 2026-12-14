import { Router } from 'express';
import { v4 as uuidv4 } from 'uuid';
import { z } from 'zod';
import { query } from '../../db/client.js';
import { authenticate, optionalAuthenticate, requireRole } from '../../middleware/auth.js';
import { dispatchNotification } from '../../services/integrations/notification.adapter.js';
import { ForbiddenError, NotFoundError } from '../../utils/errors.js';
import { sendSuccess } from '../../utils/response.js';

const router = Router();

const createInquirySchema = z.object({
  listingId: z.string().uuid(),
  prospectName: z.string().min(2).max(120),
  prospectEmail: z.string().email(),
  prospectPhone: z.string().max(30).optional(),
  message: z.string().min(5).max(1500),
  preferredMoveIn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
});

const updateInquirySchema = z.object({
  status: z.enum(['new', 'contacted', 'visit_scheduled', 'converted', 'closed']),
  notes: z.string().max(1000).optional(),
});

router.post('/', optionalAuthenticate, async (req, res, next) => {
  try {
    const input = createInquirySchema.parse(req.body);
    const listingRes = await query<{
      id: string;
      unit_id: string;
      property_id: string;
      broker_id: string | null;
      owner_id: string;
      headline: string;
    }>(
      `SELECT l.id, l.unit_id, l.property_id, p.broker_id, p.owner_id, l.headline
       FROM listings l
       JOIN properties p ON p.id = l.property_id
       WHERE l.id = $1`,
      [input.listingId]
    );
    const listing = listingRes.rows[0];
    if (!listing) throw new NotFoundError('Listing not found');

    const inquiryId = uuidv4();
    const inserted = await query(
      `INSERT INTO inquiries (
         id, listing_id, unit_id, property_id, prospect_id, prospect_name, prospect_email,
         prospect_phone, message, preferred_move_in, status, assigned_broker_id
       ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,'new',$11)
       RETURNING *`,
      [
        inquiryId,
        listing.id,
        listing.unit_id,
        listing.property_id,
        req.user?.id || null,
        input.prospectName,
        input.prospectEmail.toLowerCase(),
        input.prospectPhone || null,
        input.message,
        input.preferredMoveIn || null,
        listing.broker_id || listing.owner_id,
      ]
    );

    const notifyTarget = listing.broker_id || listing.owner_id;
    await dispatchNotification({
      userId: notifyTarget,
      title: 'New Listing Inquiry',
      body: `${input.prospectName} inquired about "${listing.headline}"`,
      idempotencyKey: `inquiry-created-${inquiryId}`,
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
      SELECT i.*, l.headline, p.title AS property_title, u.unit_number
      FROM inquiries i
      JOIN listings l ON l.id = i.listing_id
      JOIN properties p ON p.id = i.property_id
      JOIN units u ON u.id = i.unit_id
    `;
    const params: unknown[] = [];

    if (u.role === 'owner') {
      sql += ' WHERE p.owner_id = $1';
      params.push(u.id);
    } else if (u.role === 'broker') {
      sql += ' WHERE (i.assigned_broker_id = $1 OR p.broker_id = $1)';
      params.push(u.id);
    } else if (u.role === 'prospective_tenant' || u.role === 'active_tenant') {
      sql += ' WHERE (i.prospect_id = $1 OR LOWER(i.prospect_email) = LOWER($2))';
      params.push(u.id, u.email);
    } else if (u.role !== 'admin') {
      throw new ForbiddenError('Not authorized to view inquiries');
    }

    sql += ' ORDER BY i.created_at DESC';
    const result = await query(sql, params);
    return sendSuccess(res, result.rows);
  } catch (err) {
    return next(err);
  }
});

router.patch('/:id', authenticate, requireRole('broker', 'owner', 'admin'), async (req, res, next) => {
  try {
    const input = updateInquirySchema.parse(req.body);
    const existingRes = await query<{ id: string; assigned_broker_id: string | null; owner_id: string }>(
      `SELECT i.id, i.assigned_broker_id, p.owner_id
       FROM inquiries i
       JOIN properties p ON p.id = i.property_id
       WHERE i.id = $1`,
      [req.params.id]
    );
    const existing = existingRes.rows[0];
    if (!existing) throw new NotFoundError('Inquiry not found');

    const u = req.user!;
    if (u.role !== 'admin' && existing.owner_id !== u.id && existing.assigned_broker_id !== u.id) {
      throw new ForbiddenError('Not authorized to update this inquiry');
    }

    const updated = await query(
      `UPDATE inquiries
       SET status = $2, notes = COALESCE($3, notes), updated_at = NOW()
       WHERE id = $1
       RETURNING *`,
      [existing.id, input.status, input.notes || null]
    );
    return sendSuccess(res, updated.rows[0]);
  } catch (err) {
    return next(err);
  }
});

export default router;
