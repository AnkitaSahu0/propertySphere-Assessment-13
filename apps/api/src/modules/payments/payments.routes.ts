import { Router } from 'express';
import { v4 as uuidv4 } from 'uuid';
import { z } from 'zod';
import { query, withTransaction } from '../../db/client.js';
import { authenticate, requireRole } from '../../middleware/auth.js';
import { recordAuditLog } from '../../services/audit.service.js';
import { processSandboxPayment, verifyPaymentWebhookHmac } from '../../services/integrations/payment.adapter.js';
import { BadRequestError, ConflictError, ForbiddenError, NotFoundError, UnauthorizedError } from '../../utils/errors.js';
import { sendSuccess } from '../../utils/response.js';

const router = Router();

const payRentSchema = z.object({
  rentScheduleId: z.string().uuid(),
  amount: z.number().positive(),
  idempotencyKey: z.string().min(6).max(120).optional(),
  simulateFailure: z.boolean().optional(),
});

const depositTxSchema = z.object({
  txType: z.enum(['deduction', 'refund']),
  amount: z.number().positive(),
  reason: z.string().min(3).max(400),
});

router.get('/rent-schedules', authenticate, async (req, res, next) => {
  try {
    const u = req.user!;
    let sql = `
      SELECT rs.*, p.title AS property_title, un.unit_number, t.full_name AS tenant_name
      FROM rent_schedules rs
      JOIN leases l ON l.id = rs.lease_id
      JOIN properties p ON p.id = l.property_id
      JOIN units un ON un.id = rs.unit_id
      JOIN users t ON t.id = rs.tenant_id
    `;
    const params: unknown[] = [];

    if (u.role === 'active_tenant' || u.role === 'prospective_tenant') {
      sql += ' WHERE rs.tenant_id = $1';
      params.push(u.id);
    } else if (u.role === 'owner') {
      sql += ' WHERE l.owner_id = $1';
      params.push(u.id);
    } else if (u.role === 'broker') {
      sql += ' WHERE p.broker_id = $1';
      params.push(u.id);
    } else if (u.role !== 'admin') {
      throw new ForbiddenError('Not authorized to view rent schedules');
    }

    sql += ' ORDER BY rs.due_date ASC';
    const result = await query(sql, params);
    return sendSuccess(res, result.rows);
  } catch (err) {
    return next(err);
  }
});

router.get('/payments', authenticate, async (req, res, next) => {
  try {
    const u = req.user!;
    let sql = `
      SELECT pay.*, p.title AS property_title, un.unit_number, t.full_name AS tenant_name
      FROM payments pay
      JOIN leases l ON l.id = pay.lease_id
      JOIN properties p ON p.id = l.property_id
      JOIN units un ON un.id = l.unit_id
      JOIN users t ON t.id = pay.tenant_id
    `;
    const params: unknown[] = [];

    if (u.role === 'active_tenant' || u.role === 'prospective_tenant') {
      sql += ' WHERE pay.tenant_id = $1';
      params.push(u.id);
    } else if (u.role === 'owner') {
      sql += ' WHERE l.owner_id = $1';
      params.push(u.id);
    } else if (u.role !== 'admin') {
      throw new ForbiddenError('Not authorized to view payments');
    }

    sql += ' ORDER BY pay.created_at DESC';
    const result = await query(sql, params);
    return sendSuccess(res, result.rows);
  } catch (err) {
    return next(err);
  }
});

router.post('/payments/pay-rent', authenticate, async (req, res, next) => {
  try {
    const input = payRentSchema.parse(req.body);
    const idempotencyKey = req.header('idempotency-key') || input.idempotencyKey;
    if (!idempotencyKey) {
      throw new BadRequestError('Idempotency-Key header or idempotencyKey field is required', 'MISSING_IDEMPOTENCY_KEY');
    }

    // Deduplicate idempotent retries immediately
    const existingPay = await query('SELECT * FROM payments WHERE idempotency_key = $1', [idempotencyKey]);
    if (existingPay.rows.length > 0) {
      return sendSuccess(res, { payment: existingPay.rows[0], deduplicated: true });
    }

    const result = await withTransaction(async (tx) => {
      const schedRes = await tx.query<{
        id: string;
        lease_id: string;
        tenant_id: string;
        amount_due: string;
        late_fee: string;
        amount_paid: string;
        status: string;
        owner_id: string;
      }>(
        `SELECT rs.*, l.owner_id
         FROM rent_schedules rs
         JOIN leases l ON l.id = rs.lease_id
         WHERE rs.id = $1
         FOR UPDATE`,
        [input.rentScheduleId]
      );
      const sched = schedRes.rows[0];
      if (!sched) throw new NotFoundError('Rent schedule item not found');

      const u = req.user!;
      if (u.role !== 'admin' && sched.tenant_id !== u.id && sched.owner_id !== u.id) {
        throw new ForbiddenError('Not authorized to pay this rent schedule');
      }

      if (sched.status === 'paid' || sched.status === 'waived') {
        throw new ConflictError('Rent schedule is already settled', 'ALREADY_PAID');
      }

      const remainingBalance = Number(sched.amount_due) + Number(sched.late_fee) - Number(sched.amount_paid);
      if (input.amount > remainingBalance + 0.01) {
        throw new BadRequestError(
          `Payment amount (${input.amount}) exceeds remaining rent balance (${remainingBalance})`,
          'PAYMENT_AMOUNT_MISMATCH'
        );
      }

      const gateway = await processSandboxPayment({
        amount: input.amount,
        idempotencyKey,
        simulateFailure: input.simulateFailure,
      });

      const paymentId = uuidv4();
      const payIns = await tx.query(
        `INSERT INTO payments (
           id, rent_schedule_id, lease_id, tenant_id, idempotency_key,
           amount, payment_type, provider, provider_reference, status, failure_reason, paid_at
         ) VALUES ($1,$2,$3,$4,$5,$6,'rent',$7,$8,$9,$10, CASE WHEN $9 = 'succeeded' THEN NOW() ELSE NULL END)
         RETURNING *`,
        [
          paymentId,
          sched.id,
          sched.lease_id,
          sched.tenant_id,
          idempotencyKey,
          input.amount,
          gateway.provider,
          gateway.providerReference,
          gateway.status,
          gateway.failureReason || null,
        ]
      );

      if (gateway.status === 'succeeded') {
        const newPaid = Number(sched.amount_paid) + input.amount;
        const totalDue = Number(sched.amount_due) + Number(sched.late_fee);
        const nextStatus = newPaid + 0.01 >= totalDue ? 'paid' : 'partially_paid';

        await tx.query(
          `UPDATE rent_schedules SET amount_paid = $2, status = $3, updated_at = NOW() WHERE id = $1`,
          [sched.id, newPaid, nextStatus]
        );
      }

      await recordAuditLog(
        {
          actorId: u.id,
          actorRole: u.role,
          action: `payment.${gateway.status}`,
          entityType: 'payment',
          entityId: paymentId,
          requestId: res.locals.requestId,
          metadata: { amount: input.amount, idempotencyKey },
        },
        tx
      );

      return { payment: payIns.rows[0], deduplicated: false };
    });

    const statusCode = (result.payment as { status: string }).status === 'failed' ? 402 : 201;
    return sendSuccess(res, result, statusCode);
  } catch (err) {
    return next(err);
  }
});

// HMAC-verified payment webhook receiver
router.post('/payments/webhook', async (req, res, next) => {
  try {
    const signature = req.header('x-webhook-signature');
    const rawBody = JSON.stringify(req.body);
    if (!verifyPaymentWebhookHmac(rawBody, signature)) {
      throw new UnauthorizedError('Invalid webhook HMAC signature', 'INVALID_WEBHOOK_SIGNATURE');
    }

    const eventId = String(req.body?.eventId || '');
    const eventType = String(req.body?.eventType || 'payment.updated');
    if (!eventId) throw new BadRequestError('eventId is required');

    const dup = await query('SELECT id FROM webhook_events WHERE event_id = $1', [eventId]);
    if (dup.rows.length > 0) {
      return sendSuccess(res, { acknowledged: true, deduplicated: true });
    }

    await query(
      `INSERT INTO webhook_events (id, provider, event_id, event_type, payload, verified, processed_at)
       VALUES ($1, 'sandbox_pay', $2, $3, $4::jsonb, true, NOW())`,
      [uuidv4(), eventId, eventType, rawBody]
    );

    return sendSuccess(res, { acknowledged: true, deduplicated: false });
  } catch (err) {
    return next(err);
  }
});

router.get('/deposits', authenticate, async (req, res, next) => {
  try {
    const u = req.user!;
    let sql = `
      SELECT d.*, p.title AS property_title, un.unit_number, t.full_name AS tenant_name,
             l.start_date, l.end_date, l.status AS lease_status
      FROM deposits d
      JOIN leases l ON l.id = d.lease_id
      JOIN properties p ON p.id = l.property_id
      JOIN units un ON un.id = l.unit_id
      JOIN users t ON t.id = d.tenant_id
    `;
    const params: unknown[] = [];

    if (u.role === 'active_tenant' || u.role === 'prospective_tenant') {
      sql += ' WHERE d.tenant_id = $1';
      params.push(u.id);
    } else if (u.role === 'owner') {
      sql += ' WHERE l.owner_id = $1';
      params.push(u.id);
    } else if (u.role !== 'admin') {
      throw new ForbiddenError('Not authorized to view deposits');
    }

    sql += ' ORDER BY d.updated_at DESC';
    const result = await query(sql, params);
    return sendSuccess(res, result.rows);
  } catch (err) {
    return next(err);
  }
});

router.post('/deposits/:id/transactions', authenticate, requireRole('owner', 'admin'), async (req, res, next) => {
  try {
    const input = depositTxSchema.parse(req.body);
    const updated = await withTransaction(async (tx) => {
      const depRes = await tx.query<{
        id: string;
        held_amount: string;
        deducted_amount: string;
        refunded_amount: string;
        owner_id: string;
      }>(
        `SELECT d.*, l.owner_id
         FROM deposits d
         JOIN leases l ON l.id = d.lease_id
         WHERE d.id = $1
         FOR UPDATE`,
        [req.params.id]
      );
      const dep = depRes.rows[0];
      if (!dep) throw new NotFoundError('Deposit record not found');
      if (req.user!.role !== 'admin' && dep.owner_id !== req.user!.id) {
        throw new ForbiddenError('Not authorized to adjust this security deposit');
      }

      const remainingHeld =
        Number(dep.held_amount) - Number(dep.deducted_amount) - Number(dep.refunded_amount);
      if (input.amount > remainingHeld + 0.01) {
        throw new BadRequestError('Transaction amount exceeds remaining held deposit');
      }

      await tx.query(
        `INSERT INTO deposit_transactions (id, deposit_id, tx_type, amount, reason, created_by)
         VALUES ($1,$2,$3,$4,$5,$6)`,
        [uuidv4(), dep.id, input.txType, input.amount, input.reason, req.user!.id]
      );

      const newDeducted = Number(dep.deducted_amount) + (input.txType === 'deduction' ? input.amount : 0);
      const newRefunded = Number(dep.refunded_amount) + (input.txType === 'refund' ? input.amount : 0);
      const left = Number(dep.held_amount) - newDeducted - newRefunded;
      const nextStatus = left <= 0.01 ? (newRefunded > 0 ? 'refunded' : 'forfeited') : 'partially_refunded';

      const upd = await tx.query(
        `UPDATE deposits
         SET deducted_amount = $2, refunded_amount = $3, status = $4, updated_at = NOW()
         WHERE id = $1
         RETURNING *`,
        [dep.id, newDeducted, newRefunded, nextStatus]
      );
      return upd.rows[0];
    });

    return sendSuccess(res, updated, 201);
  } catch (err) {
    return next(err);
  }
});

export default router;
