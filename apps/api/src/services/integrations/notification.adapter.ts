import { v4 as uuidv4 } from 'uuid';
import { DbClient, query } from '../../db/client.js';
import { enqueueIdempotentJob } from '../queue.service.js';

export async function dispatchNotification(
  input: {
    userId: string;
    channel?: 'in_app' | 'email' | 'sms';
    title: string;
    body: string;
    idempotencyKey?: string;
  },
  tx?: DbClient
): Promise<string> {
  const notificationId = uuidv4();
  const runner = tx ? tx.query.bind(tx) : query;

  await runner(
    `INSERT INTO notifications (id, user_id, channel, title, body, status)
     VALUES ($1, $2, $3, $4, $5, 'queued')`,
    [notificationId, input.userId, input.channel || 'in_app', input.title, input.body]
  );

  // Enqueue retry-safe async notification delivery outside transaction when standalone
  if (!tx) {
    await enqueueIdempotentJob(
      'send_notification',
      input.idempotencyKey || `notif-${notificationId}`,
      { notificationId }
    );
  }

  return notificationId;
}
