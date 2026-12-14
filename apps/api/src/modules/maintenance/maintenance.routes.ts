import { Router } from 'express';
import { v4 as uuidv4 } from 'uuid';
import { z } from 'zod';
import { query, withTransaction } from '../../db/client.js';
import { authenticate, requireRole } from '../../middleware/auth.js';
import { recordAuditLog } from '../../services/audit.service.js';
import { dispatchNotification } from '../../services/integrations/notification.adapter.js';
import { ForbiddenError, NotFoundError } from '../../utils/errors.js';
import { sendSuccess } from '../../utils/response.js';

const router = Router();

const createMaintenanceSchema = z.object({
  unitId: z.string().uuid(),
  category: z.enum(['plumbing', 'electrical', 'hvac', 'structural', 'appliance', 'security', 'other']),
  priority: z.enum(['low', 'medium', 'high', 'urgent']).default('medium'),
  title: z.string().min(4).max(160),
  description: z.string().min(10).max(2000),
  estimatedCost: z.number().min(0).default(0),
});

const updateMaintenanceSchema = z.object({
  status: z.enum(['open', 'triaged', 'in_progress', 'awaiting_parts', 'resolved', 'closed']).optional(),
  assignedTo: z.string().uuid().optional(),
  estimatedCost: z.number().min(0).optional(),
  actualCost: z.number().min(0).optional(),
  note: z.string().max(1000).optional(),
});

router.get('/', authenticate, async (req, res, next) => {
  try {
    const u = req.user!;
    let sql = `
      SELECT m.*, p.title AS property_title, un.unit_number,
             rep.full_name AS reported_by_name,
             asg.full_name AS assigned_to_name
      FROM maintenance_requests m
      JOIN properties p ON p.id = m.property_id
      JOIN units un ON un.id = m.unit_id
      JOIN users rep ON rep.id = m.reported_by
      LEFT JOIN users asg ON asg.id = m.assigned_to
    `;
    const params: unknown[] = [];

    if (u.role === 'owner') {
      sql += ' WHERE p.owner_id = $1';
      params.push(u.id);
    } else if (u.role === 'facility_manager') {
      sql += ' WHERE (m.assigned_to = $1 OR p.facility_manager_id = $1)';
      params.push(u.id);
    } else if (u.role === 'active_tenant' || u.role === 'prospective_tenant') {
      sql += ' WHERE m.reported_by = $1';
      params.push(u.id);
    } else if (u.role === 'broker') {
      sql += ' WHERE p.broker_id = $1';
      params.push(u.id);
    }

    sql += ' ORDER BY m.created_at DESC';
    const result = await query(sql, params);
    return sendSuccess(res, result.rows);
  } catch (err) {
    return next(err);
  }
});

router.post('/', authenticate, async (req, res, next) => {
  try {
    const input = createMaintenanceSchema.parse(req.body);
    const u = req.user!;

    const unitRes = await query<{
      id: string;
      property_id: string;
      owner_id: string;
      facility_manager_id: string | null;
    }>(
      `SELECT un.id, un.property_id, p.owner_id, p.facility_manager_id
       FROM units un
       JOIN properties p ON p.id = un.property_id
       WHERE un.id = $1`,
      [input.unitId]
    );
    const unit = unitRes.rows[0];
    if (!unit) throw new NotFoundError('Unit not found');

    // Verify tenant actually has a lease on this unit, or user is owner/facility_manager/admin
    let leaseId: string | null = null;
    if (u.role === 'active_tenant' || u.role === 'prospective_tenant') {
      const leaseRes = await query<{ id: string }>(
        `SELECT id FROM leases WHERE unit_id = $1 AND tenant_id = $2 AND status IN ('active', 'renewal_pending')`,
        [unit.id, u.id]
      );
      if (leaseRes.rows.length === 0) {
        throw new ForbiddenError('Tenants can only open maintenance tickets for their actively leased unit');
      }
      leaseId = leaseRes.rows[0].id;
    } else if (u.role !== 'admin' && unit.owner_id !== u.id && unit.facility_manager_id !== u.id) {
      throw new ForbiddenError('Not authorized to create maintenance request for this unit');
    }

    const reqId = uuidv4();
    const created = await withTransaction(async (tx) => {
      const ins = await tx.query(
        `INSERT INTO maintenance_requests (
           id, property_id, unit_id, lease_id, reported_by, assigned_to,
           category, priority, title, description, status, estimated_cost
         ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,'open',$11)
         RETURNING *`,
        [
          reqId,
          unit.property_id,
          unit.id,
          leaseId,
          u.id,
          unit.facility_manager_id || null,
          input.category,
          input.priority,
          input.title,
          input.description,
          input.estimatedCost,
        ]
      );

      await tx.query(
        `INSERT INTO maintenance_logs (id, request_id, actor_id, from_status, to_status, note)
         VALUES ($1,$2,$3,NULL,'open','Ticket opened')`,
        [uuidv4(), reqId, u.id]
      );

      return ins.rows[0];
    });

    if (unit.facility_manager_id) {
      await dispatchNotification({
        userId: unit.facility_manager_id,
        title: `New ${input.priority.toUpperCase()} Maintenance Ticket`,
        body: input.title,
        idempotencyKey: `maint-new-${reqId}`,
      });
    }

    return sendSuccess(res, created, 201);
  } catch (err) {
    return next(err);
  }
});

router.patch(
  '/:id',
  authenticate,
  requireRole('facility_manager', 'owner', 'admin'),
  async (req, res, next) => {
    try {
      const input = updateMaintenanceSchema.parse(req.body);
      const existingRes = await query<{
        id: string;
        status: string;
        assigned_to: string | null;
        estimated_cost: string;
        actual_cost: string;
        owner_id: string;
        facility_manager_id: string | null;
      }>(
        `SELECT m.*, p.owner_id, p.facility_manager_id
         FROM maintenance_requests m
         JOIN properties p ON p.id = m.property_id
         WHERE m.id = $1`,
        [req.params.id]
      );
      const existing = existingRes.rows[0];
      if (!existing) throw new NotFoundError('Maintenance request not found');

      const u = req.user!;
      const allowed =
        u.role === 'admin' ||
        existing.owner_id === u.id ||
        existing.facility_manager_id === u.id ||
        existing.assigned_to === u.id;
      if (!allowed) throw new ForbiddenError('Not authorized to update this maintenance ticket');

      const nextStatus = input.status || existing.status;

      const updated = await withTransaction(async (tx) => {
        const upd = await tx.query(
          `UPDATE maintenance_requests
           SET status = $2,
               assigned_to = COALESCE($3, assigned_to),
               estimated_cost = COALESCE($4, estimated_cost),
               actual_cost = COALESCE($5, actual_cost),
               resolved_at = CASE WHEN $2 IN ('resolved', 'closed') AND resolved_at IS NULL THEN NOW() ELSE resolved_at END,
               updated_at = NOW()
           WHERE id = $1
           RETURNING *`,
          [
            existing.id,
            nextStatus,
            input.assignedTo || null,
            input.estimatedCost ?? null,
            input.actualCost ?? null,
          ]
        );

        await tx.query(
          `INSERT INTO maintenance_logs (id, request_id, actor_id, from_status, to_status, note)
           VALUES ($1,$2,$3,$4,$5,$6)`,
          [
            uuidv4(),
            existing.id,
            u.id,
            existing.status,
            nextStatus,
            input.note || `Updated status to ${nextStatus}`,
          ]
        );

        await recordAuditLog(
          {
            actorId: u.id,
            actorRole: u.role,
            action: 'maintenance.updated',
            entityType: 'maintenance_request',
            entityId: existing.id,
            requestId: res.locals.requestId,
          },
          tx
        );

        return upd.rows[0];
      });

      return sendSuccess(res, updated);
    } catch (err) {
      return next(err);
    }
  }
);

export default router;
