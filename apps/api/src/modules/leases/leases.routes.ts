import { Router } from 'express';
import { v4 as uuidv4 } from 'uuid';
import { z } from 'zod';
import { query, withTransaction } from '../../db/client.js';
import { authenticate, requireRole } from '../../middleware/auth.js';
import { recordAuditLog } from '../../services/audit.service.js';
import { createSandboxEnvelope, SANDBOX_ESIGN_NOTICE } from '../../services/integrations/esign.adapter.js';
import { dispatchNotification } from '../../services/integrations/notification.adapter.js';
import { storeObject } from '../../services/integrations/storage.adapter.js';
import { BadRequestError, ConflictError, ForbiddenError, NotFoundError } from '../../utils/errors.js';
import { sendSuccess } from '../../utils/response.js';

const router = Router();

const createLeaseSchema = z.object({
  applicationId: z.string().uuid().optional(),
  unitId: z.string().uuid(),
  tenantId: z.string().uuid(),
  startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  endDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  monthlyRent: z.number().positive(),
  securityDeposit: z.number().min(0),
  rentDueDay: z.number().int().min(1).max(28).default(5),
  lateFeeAmount: z.number().min(0).default(1000),
});

const signLeaseSchema = z.object({
  signerRole: z.enum(['tenant', 'owner']).optional(),
});

const renewLeaseSchema = z.object({
  newEndDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  newMonthlyRent: z.number().positive().optional(),
});

function generateMonthlyPeriods(startDateStr: string, endDateStr: string, rentDueDay: number) {
  const start = new Date(`${startDateStr}T00:00:00Z`);
  const end = new Date(`${endDateStr}T00:00:00Z`);
  const schedules: Array<{ period: string; dueDate: string }> = [];

  const cur = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth(), 1));
  while (cur <= end && schedules.length < 36) {
    const year = cur.getUTCFullYear();
    const month = cur.getUTCMonth() + 1;
    const period = `${year}-${String(month).padStart(2, '0')}`;
    const dueDate = `${period}-${String(rentDueDay).padStart(2, '0')}`;
    schedules.push({ period, dueDate });
    cur.setUTCMonth(cur.getUTCMonth() + 1);
  }
  return schedules;
}

router.get('/', authenticate, async (req, res, next) => {
  try {
    const u = req.user!;
    let sql = `
      SELECT l.*,
             p.title AS property_title, p.neighborhood, p.city,
             un.unit_number, un.bedrooms, un.area_sqft,
             t.full_name AS tenant_name, t.email AS tenant_email,
             o.full_name AS owner_name,
             se.status AS esign_status, se.external_envelope_id, se.sandbox_notice
      FROM leases l
      JOIN properties p ON p.id = l.property_id
      JOIN units un ON un.id = l.unit_id
      JOIN users t ON t.id = l.tenant_id
      JOIN users o ON o.id = l.owner_id
      LEFT JOIN signature_envelopes se ON se.lease_id = l.id
    `;
    const params: unknown[] = [];

    if (u.role === 'owner') {
      sql += ' WHERE l.owner_id = $1';
      params.push(u.id);
    } else if (u.role === 'broker') {
      sql += ' WHERE p.broker_id = $1';
      params.push(u.id);
    } else if (u.role === 'active_tenant' || u.role === 'prospective_tenant') {
      sql += ' WHERE l.tenant_id = $1';
      params.push(u.id);
    } else if (u.role === 'facility_manager') {
      sql += ' WHERE p.facility_manager_id = $1';
      params.push(u.id);
    }

    sql += ' ORDER BY l.created_at DESC';
    const result = await query(sql, params);
    return sendSuccess(res, result.rows);
  } catch (err) {
    return next(err);
  }
});

router.post('/', authenticate, requireRole('owner', 'broker', 'admin'), async (req, res, next) => {
  try {
    const input = createLeaseSchema.parse(req.body);
    if (input.endDate <= input.startDate) {
      throw new BadRequestError('Lease endDate must be strictly after startDate');
    }

    const unitRes = await query<{ id: string; property_id: string; owner_id: string; broker_id: string | null }>(
      `SELECT u.id, u.property_id, p.owner_id, p.broker_id
       FROM units u
       JOIN properties p ON p.id = u.property_id
       WHERE u.id = $1`,
      [input.unitId]
    );
    const unit = unitRes.rows[0];
    if (!unit) throw new NotFoundError('Unit not found');

    const u = req.user!;
    if (u.role !== 'admin' && unit.owner_id !== u.id && unit.broker_id !== u.id) {
      throw new ForbiddenError('Not authorized to draft a lease for this unit');
    }

    // If linked to an application, verify application is approved!
    if (input.applicationId) {
      const appRes = await query<{ id: string; status: string; unit_id: string; applicant_id: string }>(
        'SELECT id, status, unit_id, applicant_id FROM applications WHERE id = $1',
        [input.applicationId]
      );
      const app = appRes.rows[0];
      if (!app) throw new NotFoundError('Application not found');
      if (app.status !== 'approved') {
        throw new BadRequestError('Application must be approved before drafting a lease', 'APPLICATION_NOT_APPROVED');
      }
      if (app.unit_id !== input.unitId || app.applicant_id !== input.tenantId) {
        throw new BadRequestError('Application does not match target unit and tenant');
      }
    }

    const leaseData = await withTransaction(async (tx) => {
      const leaseId = uuidv4();
      const ins = await tx.query(
        `INSERT INTO leases (
           id, unit_id, property_id, application_id, tenant_id, owner_id,
           start_date, end_date, monthly_rent, security_deposit, rent_due_day, late_fee_amount, status
         ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,'pending_signature')
         RETURNING *`,
        [
          leaseId,
          unit.id,
          unit.property_id,
          input.applicationId || null,
          input.tenantId,
          unit.owner_id,
          input.startDate,
          input.endDate,
          input.monthlyRent,
          input.securityDeposit,
          input.rentDueDay,
          input.lateFeeAmount,
        ]
      );

      // Generate sandbox agreement document + e-sign envelope
      const docId = uuidv4();
      const stored = storeObject(
        `lease-${leaseId}.txt`,
        `PROPERTYSPHERE LEASE DRAFT (SANDBOX)\nLease ID: ${leaseId}\nTerm: ${input.startDate} to ${input.endDate}\nMonthly Rent: INR ${input.monthlyRent}\n${SANDBOX_ESIGN_NOTICE}\n`
      );
      await tx.query(
        `INSERT INTO documents (id, property_id, unit_id, lease_id, owner_id, uploaded_by, doc_type, title, storage_key, mime_type, size_bytes, visibility)
         VALUES ($1,$2,$3,$4,$5,$6,'lease_agreement',$7,$8,'text/plain',$9,'lease_parties')`,
        [
          docId,
          unit.property_id,
          unit.id,
          leaseId,
          unit.owner_id,
          u.id,
          `Lease Agreement (${input.startDate})`,
          stored.key,
          stored.sizeBytes,
        ]
      );

      const envData = createSandboxEnvelope(leaseId);
      await tx.query(
        `INSERT INTO signature_envelopes (id, lease_id, document_id, provider, external_envelope_id, status, sandbox_notice)
         VALUES ($1,$2,$3,$4,$5,$6,$7)`,
        [uuidv4(), leaseId, docId, envData.provider, envData.externalEnvelopeId, envData.status, envData.sandboxNotice]
      );

      await recordAuditLog(
        {
          actorId: u.id,
          actorRole: u.role,
          action: 'lease.drafted',
          entityType: 'lease',
          entityId: leaseId,
          requestId: res.locals.requestId,
        },
        tx
      );

      return ins.rows[0];
    });

    await dispatchNotification({
      userId: input.tenantId,
      title: 'Lease Ready for Sandbox Signature',
      body: 'A lease agreement has been prepared and awaits your sandbox e-signature.',
      idempotencyKey: `lease-draft-${(leaseData as { id: string }).id}`,
    });

    return sendSuccess(res, leaseData, 201);
  } catch (err) {
    return next(err);
  }
});

router.post('/:id/sign', authenticate, async (req, res, next) => {
  try {
    const input = signLeaseSchema.parse(req.body || {});
    const leaseRes = await query<{
      id: string;
      tenant_id: string;
      owner_id: string;
      status: string;
      signed_by_tenant_at: string | null;
      signed_by_owner_at: string | null;
    }>('SELECT * FROM leases WHERE id = $1', [req.params.id]);
    const lease = leaseRes.rows[0];
    if (!lease) throw new NotFoundError('Lease not found');

    const u = req.user!;
    let roleToSign: 'tenant' | 'owner' | null = null;
    if (u.id === lease.tenant_id) roleToSign = 'tenant';
    else if (u.id === lease.owner_id) roleToSign = 'owner';
    else if (u.role === 'admin' && input.signerRole) roleToSign = input.signerRole;
    else throw new ForbiddenError('Only lease tenant, owner, or admin can sign this lease');

    const updated = await withTransaction(async (tx) => {
      const sqlCol = roleToSign === 'tenant' ? 'signed_by_tenant_at' : 'signed_by_owner_at';
      const upd = await tx.query<{
        id: string;
        signed_by_tenant_at: string | null;
        signed_by_owner_at: string | null;
      }>(
        `UPDATE leases
         SET ${sqlCol} = COALESCE(${sqlCol}, NOW()),
             status = CASE WHEN status = 'draft' THEN 'pending_signature' ELSE status END,
             updated_at = NOW()
         WHERE id = $1
         RETURNING *`,
        [lease.id]
      );

      const row = upd.rows[0];
      const bothSigned = Boolean(row.signed_by_tenant_at && row.signed_by_owner_at);
      await tx.query(
        `UPDATE signature_envelopes
         SET ${roleToSign === 'tenant' ? 'tenant_signed_at' : 'owner_signed_at'} = NOW(),
             status = $2,
             updated_at = NOW()
         WHERE lease_id = $1`,
        [lease.id, bothSigned ? 'signed' : 'viewed']
      );

      await recordAuditLog(
        {
          actorId: u.id,
          actorRole: u.role,
          action: `lease.signed_${roleToSign}`,
          entityType: 'lease',
          entityId: lease.id,
          requestId: res.locals.requestId,
        },
        tx
      );

      return row;
    });

    return sendSuccess(res, {
      lease: updated,
      sandboxNotice: SANDBOX_ESIGN_NOTICE,
    });
  } catch (err) {
    return next(err);
  }
});

// Critical Rental Lifecycle Transaction: activate lease with unit row lock & overlap guard
router.post('/:id/activate', authenticate, requireRole('owner', 'admin'), async (req, res, next) => {
  try {
    const u = req.user!;
    const activated = await withTransaction(async (tx) => {
      const leaseRes = await tx.query<{
        id: string;
        unit_id: string;
        property_id: string;
        tenant_id: string;
        owner_id: string;
        start_date: string;
        end_date: string;
        monthly_rent: string;
        security_deposit: string;
        rent_due_day: number;
        status: string;
        previous_lease_id: string | null;
        signed_by_tenant_at: string | null;
        signed_by_owner_at: string | null;
      }>('SELECT * FROM leases WHERE id = $1 FOR UPDATE', [req.params.id]);

      const lease = leaseRes.rows[0];
      if (!lease) throw new NotFoundError('Lease not found');
      if (u.role !== 'admin' && lease.owner_id !== u.id) {
        throw new ForbiddenError('Only the property owner or admin can activate this lease');
      }

      if (lease.status === 'active') {
        throw new ConflictError('Lease is already active', 'LEASE_ALREADY_ACTIVE');
      }
      if (!['draft', 'pending_signature'].includes(lease.status)) {
        throw new BadRequestError(`Cannot activate lease from status '${lease.status}'`);
      }

      if (!lease.signed_by_tenant_at || !lease.signed_by_owner_at) {
        throw new BadRequestError(
          'Both tenant and owner sandbox signatures are required before lease activation',
          'CONTRACT_SIGNATURES_INCOMPLETE'
        );
      }

      // Lock target unit row to serialize concurrent lease activations
      await tx.query('SELECT id FROM units WHERE id = $1 FOR UPDATE', [lease.unit_id]);

      const overlap = await tx.query<{ id: string }>(
        `SELECT id FROM leases
         WHERE unit_id = $1
           AND id <> $2
           AND status IN ('active', 'renewal_pending')
           AND start_date < $4::date
           AND end_date > $3::date`,
        [lease.unit_id, lease.id, lease.start_date, lease.end_date]
      );
      if (overlap.rows.length > 0) {
        throw new ConflictError(
          'Unit already has an overlapping active lease for this date range',
          'OVERLAPPING_ACTIVE_LEASE'
        );
      }

      if (lease.previous_lease_id) {
        await tx.query(
          `UPDATE leases SET status = 'renewed', updated_at = NOW() WHERE id = $1`,
          [lease.previous_lease_id]
        );
      }

      const updLease = await tx.query(
        `UPDATE leases
         SET status = 'active', activated_at = NOW(), updated_at = NOW()
         WHERE id = $1
         RETURNING *`,
        [lease.id]
      );

      await tx.query(
        `UPDATE units SET occupancy_status = 'occupied', updated_at = NOW() WHERE id = $1`,
        [lease.unit_id]
      );

      await tx.query(
        `UPDATE listings SET status = 'leased', updated_at = NOW()
         WHERE unit_id = $1 AND status = 'active'`,
        [lease.unit_id]
      );

      await tx.query(
        `UPDATE users SET role = 'active_tenant', updated_at = NOW()
         WHERE id = $1 AND role = 'prospective_tenant'`,
        [lease.tenant_id]
      );

      // Generate monthly rent schedule entries
      const startIso = String(lease.start_date).slice(0, 10);
      const endIso = String(lease.end_date).slice(0, 10);
      const periods = generateMonthlyPeriods(startIso, endIso, lease.rent_due_day);
      for (const p of periods) {
        await tx.query(
          `INSERT INTO rent_schedules (id, lease_id, unit_id, tenant_id, billing_period, due_date, amount_due, status)
           VALUES ($1,$2,$3,$4,$5,$6,$7,'upcoming')
           ON CONFLICT (lease_id, billing_period) DO NOTHING`,
          [uuidv4(), lease.id, lease.unit_id, lease.tenant_id, p.period, p.dueDate, Number(lease.monthly_rent)]
        );
      }

      // Initialize deposit escrow record
      const depId = uuidv4();
      await tx.query(
        `INSERT INTO deposits (id, lease_id, tenant_id, held_amount, status)
         VALUES ($1,$2,$3,$4,'held')
         ON CONFLICT (lease_id) DO NOTHING`,
        [depId, lease.id, lease.tenant_id, Number(lease.security_deposit)]
      );

      await recordAuditLog(
        {
          actorId: u.id,
          actorRole: u.role,
          action: 'lease.activated',
          entityType: 'lease',
          entityId: lease.id,
          requestId: res.locals.requestId,
          metadata: { rentSchedulesGenerated: periods.length },
        },
        tx
      );

      return updLease.rows[0];
    });

    return sendSuccess(res, activated);
  } catch (err) {
    return next(err);
  }
});

router.post('/:id/renew', authenticate, requireRole('owner', 'admin'), async (req, res, next) => {
  try {
    const input = renewLeaseSchema.parse(req.body);
    const curRes = await query<{
      id: string;
      unit_id: string;
      property_id: string;
      tenant_id: string;
      owner_id: string;
      end_date: string;
      monthly_rent: string;
      security_deposit: string;
      rent_due_day: number;
      late_fee_amount: string;
      status: string;
    }>('SELECT * FROM leases WHERE id = $1', [req.params.id]);

    const current = curRes.rows[0];
    if (!current) throw new NotFoundError('Lease not found');
    if (req.user!.role !== 'admin' && current.owner_id !== req.user!.id) {
      throw new ForbiddenError('Not authorized to renew this lease');
    }
    if (current.status !== 'active') {
      throw new BadRequestError('Only active leases can be renewed');
    }

    const endIso = String(current.end_date).slice(0, 10);
    const nextStartDateObj = new Date(`${endIso}T00:00:00Z`);
    nextStartDateObj.setUTCDate(nextStartDateObj.getUTCDate() + 1);
    const nextStartDate = nextStartDateObj.toISOString().slice(0, 10);

    if (input.newEndDate <= nextStartDate) {
      throw new BadRequestError('Renewal end date must be after the new start date');
    }

    const renewed = await withTransaction(async (tx) => {
      const renewalId = uuidv4();
      const ins = await tx.query(
        `INSERT INTO leases (
           id, unit_id, property_id, tenant_id, owner_id, start_date, end_date,
           monthly_rent, security_deposit, rent_due_day, late_fee_amount, status, previous_lease_id
         ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,'pending_signature',$12)
         RETURNING *`,
        [
          renewalId,
          current.unit_id,
          current.property_id,
          current.tenant_id,
          current.owner_id,
          nextStartDate,
          input.newEndDate,
          input.newMonthlyRent ?? Number(current.monthly_rent),
          Number(current.security_deposit),
          current.rent_due_day,
          Number(current.late_fee_amount),
          current.id,
        ]
      );

      await tx.query(
        `UPDATE leases SET status = 'renewal_pending', updated_at = NOW() WHERE id = $1`,
        [current.id]
      );

      return ins.rows[0];
    });

    return sendSuccess(res, renewed, 201);
  } catch (err) {
    return next(err);
  }
});

router.post('/:id/terminate', authenticate, requireRole('owner', 'admin'), async (req, res, next) => {
  try {
    const leaseRes = await query<{ id: string; unit_id: string; owner_id: string; status: string }>(
      'SELECT id, unit_id, owner_id, status FROM leases WHERE id = $1',
      [req.params.id]
    );
    const lease = leaseRes.rows[0];
    if (!lease) throw new NotFoundError('Lease not found');
    if (req.user!.role !== 'admin' && lease.owner_id !== req.user!.id) {
      throw new ForbiddenError('Not authorized to terminate this lease');
    }

    const terminated = await withTransaction(async (tx) => {
      const upd = await tx.query(
        `UPDATE leases SET status = 'terminated', terminated_at = NOW(), updated_at = NOW() WHERE id = $1 RETURNING *`,
        [lease.id]
      );
      await tx.query(`UPDATE units SET occupancy_status = 'vacant', updated_at = NOW() WHERE id = $1`, [lease.unit_id]);
      await recordAuditLog(
        {
          actorId: req.user!.id,
          actorRole: req.user!.role,
          action: 'lease.terminated',
          entityType: 'lease',
          entityId: lease.id,
          requestId: res.locals.requestId,
        },
        tx
      );
      return upd.rows[0];
    });

    return sendSuccess(res, terminated);
  } catch (err) {
    return next(err);
  }
});

export default router;
