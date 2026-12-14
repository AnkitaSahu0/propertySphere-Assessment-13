import { Router } from 'express';
import { v4 as uuidv4 } from 'uuid';
import { z } from 'zod';
import { query } from '../../db/client.js';
import { authenticate, requireRole } from '../../middleware/auth.js';
import { recordAuditLog } from '../../services/audit.service.js';
import { dispatchNotification } from '../../services/integrations/notification.adapter.js';
import { ConflictError, ForbiddenError, NotFoundError } from '../../utils/errors.js';
import { sendSuccess } from '../../utils/response.js';

const router = Router();

const createApplicationSchema = z.object({
  listingId: z.string().uuid(),
  monthlyIncome: z.number().min(0),
  employerName: z.string().min(2).max(160),
  occupantsCount: z.number().int().min(1).max(15).default(1),
  desiredStartDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  desiredTermMonths: z.number().int().min(1).max(60).default(12),
  notes: z.string().max(1000).optional(),
});

const reviewApplicationSchema = z.object({
  status: z.enum(['under_review', 'approved', 'rejected', 'withdrawn']),
  decisionReason: z.string().max(500).optional(),
});

router.post('/', authenticate, async (req, res, next) => {
  try {
    const input = createApplicationSchema.parse(req.body);
    const applicantId = req.user!.id;

    const listingRes = await query<{
      id: string;
      unit_id: string;
      property_id: string;
      status: string;
      occupancy_status: string;
      owner_id: string;
      headline: string;
    }>(
      `SELECT l.id, l.unit_id, l.property_id, l.status, u.occupancy_status, p.owner_id, l.headline
       FROM listings l
       JOIN units u ON u.id = l.unit_id
       JOIN properties p ON p.id = l.property_id
       WHERE l.id = $1`,
      [input.listingId]
    );

    const listing = listingRes.rows[0];
    if (!listing) throw new NotFoundError('Listing not found');
    if (listing.status !== 'active' || listing.occupancy_status === 'occupied') {
      throw new ConflictError('This unit is no longer accepting new rental applications', 'UNIT_NOT_AVAILABLE');
    }

    const dupCheck = await query<{ id: string }>(
      `SELECT id FROM applications
       WHERE unit_id = $1 AND applicant_id = $2 AND status IN ('submitted', 'under_review', 'approved')`,
      [listing.unit_id, applicantId]
    );
    if (dupCheck.rows.length > 0) {
      throw new ConflictError(
        'You already have an active application for this unit',
        'DUPLICATE_APPLICATION'
      );
    }

    const appId = uuidv4();
    const inserted = await query(
      `INSERT INTO applications (
         id, listing_id, unit_id, property_id, applicant_id, monthly_income,
         employer_name, occupants_count, desired_start_date, desired_term_months, notes, status
       ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,'submitted')
       RETURNING *`,
      [
        appId,
        listing.id,
        listing.unit_id,
        listing.property_id,
        applicantId,
        input.monthlyIncome,
        input.employerName,
        input.occupantsCount,
        input.desiredStartDate,
        input.desiredTermMonths,
        input.notes || null,
      ]
    );

    await recordAuditLog({
      actorId: applicantId,
      actorRole: req.user!.role,
      action: 'application.submitted',
      entityType: 'application',
      entityId: appId,
      requestId: res.locals.requestId,
      metadata: { unitId: listing.unit_id },
    });

    await dispatchNotification({
      userId: listing.owner_id,
      title: 'New Rental Application',
      body: `${req.user!.fullName} applied for "${listing.headline}"`,
      idempotencyKey: `app-submitted-${appId}`,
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
      SELECT a.*,
             p.title AS property_title, p.neighborhood, p.city,
             un.unit_number, un.monthly_rent, un.security_deposit,
             l.headline,
             ap.full_name AS applicant_name, ap.email AS applicant_email
      FROM applications a
      JOIN properties p ON p.id = a.property_id
      JOIN units un ON un.id = a.unit_id
      JOIN listings l ON l.id = a.listing_id
      JOIN users ap ON ap.id = a.applicant_id
    `;
    const params: unknown[] = [];

    if (u.role === 'owner') {
      sql += ' WHERE p.owner_id = $1';
      params.push(u.id);
    } else if (u.role === 'broker') {
      sql += ' WHERE p.broker_id = $1';
      params.push(u.id);
    } else if (u.role === 'prospective_tenant' || u.role === 'active_tenant') {
      sql += ' WHERE a.applicant_id = $1';
      params.push(u.id);
    } else if (u.role !== 'admin') {
      throw new ForbiddenError('Not authorized to view rental applications');
    }

    sql += ' ORDER BY a.created_at DESC';
    const result = await query(sql, params);
    return sendSuccess(res, result.rows);
  } catch (err) {
    return next(err);
  }
});

router.patch('/:id/status', authenticate, async (req, res, next) => {
  try {
    const input = reviewApplicationSchema.parse(req.body);
    const appRes = await query<{
      id: string;
      applicant_id: string;
      unit_id: string;
      property_id: string;
      status: string;
      owner_id: string;
      broker_id: string | null;
    }>(
      `SELECT a.*, p.owner_id, p.broker_id
       FROM applications a
       JOIN properties p ON p.id = a.property_id
       WHERE a.id = $1`,
      [req.params.id]
    );
    const app = appRes.rows[0];
    if (!app) throw new NotFoundError('Application not found');

    const u = req.user!;
    if (input.status === 'withdrawn') {
      if (u.role !== 'admin' && app.applicant_id !== u.id) {
        throw new ForbiddenError('Only the applicant can withdraw an application');
      }
    } else {
      if (u.role !== 'admin' && app.owner_id !== u.id && app.broker_id !== u.id) {
        throw new ForbiddenError('Only the property owner, assigned broker, or admin can review applications');
      }
    }

    const updated = await query(
      `UPDATE applications
       SET status = $2,
           reviewed_by = $3,
           decision_reason = COALESCE($4, decision_reason),
           updated_at = NOW()
       WHERE id = $1
       RETURNING *`,
      [app.id, input.status, u.id, input.decisionReason || null]
    );

    await recordAuditLog({
      actorId: u.id,
      actorRole: u.role,
      action: `application.${input.status}`,
      entityType: 'application',
      entityId: app.id,
      requestId: res.locals.requestId,
    });

    await dispatchNotification({
      userId: app.applicant_id,
      title: `Application ${input.status.replace('_', ' ')}`,
      body: input.decisionReason || `Your rental application status changed to ${input.status}.`,
      idempotencyKey: `app-status-${app.id}-${input.status}`,
    });

    return sendSuccess(res, updated.rows[0]);
  } catch (err) {
    return next(err);
  }
});

// Explicit helper endpoint for owner/admin to verify role guard
router.delete('/:id', authenticate, requireRole('admin'), async (req, res, next) => {
  try {
    const del = await query('DELETE FROM applications WHERE id = $1 RETURNING id', [req.params.id]);
    if (del.rows.length === 0) throw new NotFoundError('Application not found');
    return sendSuccess(res, { deleted: true });
  } catch (err) {
    return next(err);
  }
});

export default router;
