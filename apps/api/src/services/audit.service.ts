import { v4 as uuidv4 } from 'uuid';
import { DbClient, query } from '../db/client.js';

export interface AuditEntryInput {
  actorId?: string | null;
  actorRole?: string | null;
  action: string;
  entityType: string;
  entityId: string;
  requestId?: string | null;
  metadata?: Record<string, unknown>;
}

export async function recordAuditLog(entry: AuditEntryInput, tx?: DbClient): Promise<void> {
  const runner = tx ? tx.query.bind(tx) : query;
  await runner(
    `INSERT INTO audit_logs (id, actor_id, actor_role, action, entity_type, entity_id, request_id, metadata)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8::jsonb)`,
    [
      uuidv4(),
      entry.actorId ?? null,
      entry.actorRole ?? null,
      entry.action,
      entry.entityType,
      entry.entityId,
      entry.requestId ?? null,
      JSON.stringify(entry.metadata ?? {}),
    ]
  );
}
