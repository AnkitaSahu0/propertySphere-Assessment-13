import { Router } from 'express';
import { v4 as uuidv4 } from 'uuid';
import { z } from 'zod';
import { query } from '../../db/client.js';
import { authenticate, AuthUser } from '../../middleware/auth.js';
import { recordAuditLog } from '../../services/audit.service.js';
import {
  createSignedDocumentToken,
  readStoredObject,
  storeObject,
  verifySignedDocumentToken,
} from '../../services/integrations/storage.adapter.js';
import { ForbiddenError, NotFoundError, UnauthorizedError } from '../../utils/errors.js';
import { sendSuccess } from '../../utils/response.js';

const router = Router();

const uploadDocumentSchema = z.object({
  propertyId: z.string().uuid().optional(),
  unitId: z.string().uuid().optional(),
  leaseId: z.string().uuid().optional(),
  docType: z.enum(['lease_agreement', 'inspection_report', 'id_verification', 'floorplan', 'receipt', 'insurance']),
  title: z.string().min(3).max(160),
  contentText: z.string().min(5).max(50000),
  visibility: z.enum(['private', 'lease_parties', 'property_staff']).default('lease_parties'),
});

async function canAccessDocument(
  doc: {
    owner_id: string;
    uploaded_by: string;
    lease_id: string | null;
    property_id: string | null;
    visibility: string;
  },
  user: AuthUser
): Promise<boolean> {
  if (user.role === 'admin') return true;
  if (doc.owner_id === user.id || doc.uploaded_by === user.id) return true;

  if (doc.visibility === 'private') {
    return false;
  }

  if (doc.lease_id) {
    const leaseRes = await query<{ tenant_id: string; owner_id: string }>(
      'SELECT tenant_id, owner_id FROM leases WHERE id = $1',
      [doc.lease_id]
    );
    const lease = leaseRes.rows[0];
    if (lease && (lease.tenant_id === user.id || lease.owner_id === user.id)) {
      return true;
    }
  }

  if (doc.visibility === 'property_staff' && doc.property_id) {
    const propRes = await query<{ broker_id: string | null; facility_manager_id: string | null }>(
      'SELECT broker_id, facility_manager_id FROM properties WHERE id = $1',
      [doc.property_id]
    );
    const prop = propRes.rows[0];
    if (prop && (prop.broker_id === user.id || prop.facility_manager_id === user.id)) {
      return true;
    }
  }

  return false;
}

router.get('/', authenticate, async (req, res, next) => {
  try {
    const u = req.user!;
    const allRes = await query<{
      id: string;
      property_id: string | null;
      unit_id: string | null;
      lease_id: string | null;
      owner_id: string;
      uploaded_by: string;
      doc_type: string;
      title: string;
      mime_type: string;
      size_bytes: number;
      visibility: string;
      created_at: string;
      property_title: string | null;
    }>(
      `SELECT d.id, d.property_id, d.unit_id, d.lease_id, d.owner_id, d.uploaded_by,
              d.doc_type, d.title, d.mime_type, d.size_bytes, d.visibility, d.created_at,
              p.title AS property_title
       FROM documents d
       LEFT JOIN properties p ON p.id = d.property_id
       ORDER BY d.created_at DESC`
    );

    const visible = [];
    for (const d of allRes.rows) {
      if (await canAccessDocument(d, u)) {
        visible.push(d);
      }
    }

    return sendSuccess(res, visible);
  } catch (err) {
    return next(err);
  }
});

router.post('/', authenticate, async (req, res, next) => {
  try {
    const input = uploadDocumentSchema.parse(req.body);
    const u = req.user!;
    const docId = uuidv4();
    const stored = storeObject(`doc-${docId}.txt`, input.contentText);

    let ownerId = u.id;
    if (input.propertyId) {
      const propRes = await query<{ owner_id: string }>('SELECT owner_id FROM properties WHERE id = $1', [
        input.propertyId,
      ]);
      if (propRes.rows[0]) ownerId = propRes.rows[0].owner_id;
    }

    const ins = await query(
      `INSERT INTO documents (
         id, property_id, unit_id, lease_id, owner_id, uploaded_by,
         doc_type, title, storage_key, mime_type, size_bytes, visibility
       ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,'text/plain',$10,$11)
       RETURNING id, property_id, unit_id, lease_id, owner_id, uploaded_by, doc_type, title, mime_type, size_bytes, visibility, created_at`,
      [
        docId,
        input.propertyId || null,
        input.unitId || null,
        input.leaseId || null,
        ownerId,
        u.id,
        input.docType,
        input.title,
        stored.key,
        stored.sizeBytes,
        input.visibility,
      ]
    );

    await recordAuditLog({
      actorId: u.id,
      actorRole: u.role,
      action: 'document.uploaded',
      entityType: 'document',
      entityId: docId,
      requestId: res.locals.requestId,
    });

    return sendSuccess(res, ins.rows[0], 201);
  } catch (err) {
    return next(err);
  }
});

router.post('/:id/signed-url', authenticate, async (req, res, next) => {
  try {
    const docRes = await query<{
      id: string;
      owner_id: string;
      uploaded_by: string;
      lease_id: string | null;
      property_id: string | null;
      visibility: string;
    }>('SELECT * FROM documents WHERE id = $1', [req.params.id]);

    const doc = docRes.rows[0];
    if (!doc) throw new NotFoundError('Document not found');

    const ok = await canAccessDocument(doc, req.user!);
    if (!ok) throw new ForbiddenError('Access to this document is restricted');

    const token = createSignedDocumentToken(doc.id, req.user!.id, 300);
    return sendSuccess(res, {
      documentId: doc.id,
      downloadUrl: `/api/v1/documents/${doc.id}/download?token=${encodeURIComponent(token)}`,
      expiresInSeconds: 300,
    });
  } catch (err) {
    return next(err);
  }
});

router.get('/:id/download', async (req, res, next) => {
  try {
    const docRes = await query<{
      id: string;
      owner_id: string;
      uploaded_by: string;
      lease_id: string | null;
      property_id: string | null;
      visibility: string;
      storage_key: string;
      mime_type: string;
      title: string;
    }>('SELECT * FROM documents WHERE id = $1', [req.params.id]);

    const doc = docRes.rows[0];
    if (!doc) throw new NotFoundError('Document not found');

    const token = typeof req.query.token === 'string' ? req.query.token : null;
    if (token) {
      const verified = verifySignedDocumentToken(token, doc.id);
      if (!verified.valid) {
        throw new UnauthorizedError('Invalid or expired document download token');
      }
    } else {
      // Require standard Bearer auth if no signed token provided
      await new Promise<void>((resolve, reject) => {
        authenticate(req, res, (err) => (err ? reject(err) : resolve()));
      });
      const ok = await canAccessDocument(doc, req.user!);
      if (!ok) throw new ForbiddenError('Access to this document is restricted');
    }

    const bytes = readStoredObject(doc.storage_key);
    if (!bytes) throw new NotFoundError('Stored document payload not found');

    res.setHeader('Content-Type', doc.mime_type);
    res.setHeader('Content-Disposition', `inline; filename="${doc.storage_key}"`);
    return res.status(200).send(bytes);
  } catch (err) {
    return next(err);
  }
});

export default router;
