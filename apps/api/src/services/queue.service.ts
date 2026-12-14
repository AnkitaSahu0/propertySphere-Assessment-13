import { Queue } from 'bullmq';
import { Redis } from 'ioredis';
import { v4 as uuidv4 } from 'uuid';
import { env } from '../config/env.js';
import { query } from '../db/client.js';
import { logger } from '../utils/logger.js';

let redisClient: Redis | null = null;
let jobQueue: Queue | null = null;

const memoryCache = new Map<string, { value: string; expiresAt: number }>();

export function initRedisAndQueue() {
  if (!env.redisEnabled) return;
  try {
    redisClient = new Redis(env.redisUrl, {
      maxRetriesPerRequest: null,
      enableReadyCheck: true,
      lazyConnect: true,
    });
    redisClient.on('error', (err) => {
      logger.warn({ err: err.message }, 'Redis connection warning; falling back to local cache');
    });
    jobQueue = new Queue('propertysphere-jobs', {
      connection: { url: env.redisUrl },
      defaultJobOptions: {
        attempts: 3,
        backoff: { type: 'exponential', delay: 1000 },
        removeOnComplete: 100,
        removeOnFail: 200,
      },
    });
  } catch (err) {
    logger.warn({ err }, 'Could not initialize Redis/BullMQ; using database-backed outbox');
  }
}

export async function cacheGet(key: string): Promise<string | null> {
  if (redisClient && redisClient.status === 'ready') {
    return redisClient.get(key);
  }
  const hit = memoryCache.get(key);
  if (!hit) return null;
  if (Date.now() > hit.expiresAt) {
    memoryCache.delete(key);
    return null;
  }
  return hit.value;
}

export async function cacheSet(key: string, value: string, ttlSeconds = 60): Promise<void> {
  if (redisClient && redisClient.status === 'ready') {
    await redisClient.set(key, value, 'EX', ttlSeconds);
    return;
  }
  memoryCache.set(key, { value, expiresAt: Date.now() + ttlSeconds * 1000 });
}

export async function enqueueIdempotentJob(
  jobType: string,
  idempotencyKey: string,
  payload: Record<string, unknown>
): Promise<{ jobId: string; deduplicated: boolean }> {
  const existing = await query<{ id: string }>(
    'SELECT id FROM background_jobs WHERE idempotency_key = $1',
    [idempotencyKey]
  );
  if (existing.rows.length > 0) {
    return { jobId: existing.rows[0].id, deduplicated: true };
  }

  const jobId = uuidv4();
  await query(
    `INSERT INTO background_jobs (id, job_type, idempotency_key, payload, status, attempts)
     VALUES ($1, $2, $3, $4::jsonb, 'queued', 0)
     ON CONFLICT (idempotency_key) DO NOTHING`,
    [jobId, jobType, idempotencyKey, JSON.stringify(payload)]
  );

  if (jobQueue) {
    try {
      await jobQueue.add(jobType, { jobId, ...payload }, { jobId: idempotencyKey });
    } catch (err) {
      logger.warn({ err, jobId, jobType }, 'BullMQ enqueue failed; DB outbox retains job for recovery');
    }
  } else {
    // Immediate safe processing for local mode without Redis
    await processBackgroundJobById(jobId).catch((err) => {
      logger.warn({ err, jobId }, 'Local background job execution recorded failure for retry');
    });
  }

  return { jobId, deduplicated: false };
}

export async function processBackgroundJobById(jobId: string): Promise<void> {
  const res = await query<{
    id: string;
    job_type: string;
    payload: Record<string, unknown>;
    attempts: number;
    status: string;
  }>('SELECT id, job_type, payload, attempts, status FROM background_jobs WHERE id = $1', [jobId]);

  if (res.rows.length === 0) return;
  const job = res.rows[0];
  if (job.status === 'completed') return;

  await query(
    `UPDATE background_jobs SET status = 'processing', attempts = attempts + 1, updated_at = NOW() WHERE id = $1`,
    [jobId]
  );

  try {
    if (job.job_type === 'simulate_failure') {
      throw new Error('Simulated transient worker outage for dead-letter testing');
    }

    if (job.job_type === 'send_notification' && job.payload.notificationId) {
      await query(
        `UPDATE notifications SET status = 'sent' WHERE id = $1`,
        [job.payload.notificationId]
      );
    }

    if (job.job_type === 'refresh_overdue_rents') {
      await query(
        `UPDATE rent_schedules
         SET status = 'overdue',
             late_fee = CASE WHEN late_fee = 0 THEN 1000 ELSE late_fee END,
             updated_at = NOW()
         WHERE status IN ('due', 'upcoming') AND due_date < CURRENT_DATE`
      );
    }

    await query(
      `UPDATE background_jobs SET status = 'completed', last_error = NULL, updated_at = NOW() WHERE id = $1`,
      [jobId]
    );
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unknown worker error';
    await query(
      `UPDATE background_jobs SET status = 'failed', last_error = $2, updated_at = NOW() WHERE id = $1`,
      [jobId, message]
    );
    throw err;
  }
}

export async function closeQueue() {
  if (jobQueue) {
    await jobQueue.close();
    jobQueue = null;
  }
  if (redisClient) {
    await redisClient.quit();
    redisClient = null;
  }
}
