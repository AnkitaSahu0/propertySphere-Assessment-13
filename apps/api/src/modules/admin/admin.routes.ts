import { Router } from 'express';
import { z } from 'zod';
import { query } from '../../db/client.js';
import { authenticate, requireRole } from '../../middleware/auth.js';
import { enqueueIdempotentJob, processBackgroundJobById } from '../../services/queue.service.js';
import { NotFoundError } from '../../utils/errors.js';
import { sendSuccess } from '../../utils/response.js';

const router = Router();

router.get('/notifications', authenticate, async (req, res, next) => {
  try {
    const resNotifs = await query(
      'SELECT * FROM notifications WHERE user_id = $1 ORDER BY created_at DESC LIMIT 50',
      [req.user!.id]
    );
    return sendSuccess(res, resNotifs.rows);
  } catch (err) {
    return next(err);
  }
});

router.patch('/notifications/:id/read', authenticate, async (req, res, next) => {
  try {
    const upd = await query(
      `UPDATE notifications SET status = 'read' WHERE id = $1 AND user_id = $2 RETURNING *`,
      [req.params.id, req.user!.id]
    );
    if (upd.rows.length === 0) throw new NotFoundError('Notification not found');
    return sendSuccess(res, upd.rows[0]);
  } catch (err) {
    return next(err);
  }
});

router.get('/admin/users', authenticate, requireRole('admin'), async (_req, res, next) => {
  try {
    const users = await query(
      'SELECT id, email, full_name, phone, role, status, created_at FROM users ORDER BY created_at DESC'
    );
    return sendSuccess(res, users.rows);
  } catch (err) {
    return next(err);
  }
});

router.patch('/admin/users/:id', authenticate, requireRole('admin'), async (req, res, next) => {
  try {
    const schema = z.object({
      role: z.enum(['owner', 'broker', 'prospective_tenant', 'active_tenant', 'facility_manager', 'admin']).optional(),
      status: z.enum(['active', 'suspended']).optional(),
    });
    const input = schema.parse(req.body);
    const upd = await query(
      `UPDATE users
       SET role = COALESCE($2, role),
           status = COALESCE($3, status),
           updated_at = NOW()
       WHERE id = $1
       RETURNING id, email, full_name, phone, role, status`,
      [req.params.id, input.role || null, input.status || null]
    );
    if (upd.rows.length === 0) throw new NotFoundError('User not found');
    return sendSuccess(res, upd.rows[0]);
  } catch (err) {
    return next(err);
  }
});

router.get('/admin/audit-logs', authenticate, requireRole('admin'), async (_req, res, next) => {
  try {
    const logs = await query(
      `SELECT a.*, u.email AS actor_email, u.full_name AS actor_name
       FROM audit_logs a
       LEFT JOIN users u ON u.id = a.actor_id
       ORDER BY a.created_at DESC
       LIMIT 100`
    );
    return sendSuccess(res, logs.rows);
  } catch (err) {
    return next(err);
  }
});

router.get('/admin/jobs', authenticate, requireRole('admin'), async (_req, res, next) => {
  try {
    const jobs = await query('SELECT * FROM background_jobs ORDER BY created_at DESC LIMIT 50');
    return sendSuccess(res, jobs.rows);
  } catch (err) {
    return next(err);
  }
});

router.post('/admin/jobs/overdue-sweep', authenticate, requireRole('admin', 'owner'), async (_req, res, next) => {
  try {
    const bucket = new Date().toISOString().slice(0, 16);
    const out = await enqueueIdempotentJob('refresh_overdue_rents', `overdue-sweep-${bucket}`, {});
    return sendSuccess(res, out);
  } catch (err) {
    return next(err);
  }
});

router.post('/admin/jobs/:id/retry', authenticate, requireRole('admin'), async (req, res, next) => {
  try {
    await processBackgroundJobById(req.params.id);
    const jobRes = await query('SELECT * FROM background_jobs WHERE id = $1', [req.params.id]);
    if (jobRes.rows.length === 0) throw new NotFoundError('Job not found');
    return sendSuccess(res, jobRes.rows[0]);
  } catch (err) {
    return next(err);
  }
});

// Assessment 15 Incident Simulation Diagnostics — verifies key integrity invariants live
router.get('/admin/incidents/diagnostics', authenticate, requireRole('admin'), async (_req, res, next) => {
  try {
    const overlappingLeases = await query<{ unit_id: string; overlap_count: string }>(
      `SELECT l1.unit_id, COUNT(*)::text AS overlap_count
       FROM leases l1
       JOIN leases l2 ON l1.unit_id = l2.unit_id AND l1.id < l2.id
       WHERE l1.status IN ('active', 'renewal_pending')
         AND l2.status IN ('active', 'renewal_pending')
         AND l1.start_date < l2.end_date
         AND l1.end_date > l2.start_date
       GROUP BY l1.unit_id`
    );

    const occupiedWithoutActiveLease = await query<{ id: string; unit_number: string }>(
      `SELECT u.id, u.unit_number
       FROM units u
       WHERE u.occupancy_status = 'occupied'
         AND NOT EXISTS (
           SELECT 1 FROM leases l WHERE l.unit_id = u.id AND l.status IN ('active', 'renewal_pending')
         )`
    );

    const duplicateApps = await query<{ unit_id: string; applicant_id: string; cnt: string }>(
      `SELECT unit_id, applicant_id, COUNT(*)::text AS cnt
       FROM applications
       WHERE status IN ('submitted', 'under_review', 'approved')
       GROUP BY unit_id, applicant_id
       HAVING COUNT(*) > 1`
    );

    const paymentMismatches = await query<{ id: string }>(
      `SELECT rs.id
       FROM rent_schedules rs
       WHERE rs.amount_paid > (rs.amount_due + rs.late_fee + 0.01)`
    );

    const failedJobs = await query<{ id: string; job_type: string; last_error: string }>(
      `SELECT id, job_type, last_error FROM background_jobs WHERE status = 'failed'`
    );

    return sendSuccess(res, {
      checkedAt: new Date().toISOString(),
      invariants: {
        noOverlappingActiveLeases: overlappingLeases.rows.length === 0,
        availabilityMatchesActiveLeases: occupiedWithoutActiveLease.rows.length === 0,
        noDuplicateActiveApplications: duplicateApps.rows.length === 0,
        noRentPaymentOverflows: paymentMismatches.rows.length === 0,
      },
      anomalies: {
        overlappingLeases: overlappingLeases.rows,
        occupiedWithoutActiveLease: occupiedWithoutActiveLease.rows,
        duplicateApplications: duplicateApps.rows,
        paymentMismatches: paymentMismatches.rows,
        failedJobs: failedJobs.rows,
      },
    });
  } catch (err) {
    return next(err);
  }
});

export default router;
