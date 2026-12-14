import dotenv from 'dotenv';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Worker } from 'bullmq';
import { Pool } from 'pg';
import pino from 'pino';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, '../../../.env') });

const logger = pino({ level: process.env.LOG_LEVEL || 'info' });
const redisUrl = process.env.REDIS_URL || 'redis://localhost:6379';
const databaseUrl =
  process.env.DATABASE_URL || 'postgresql://propertysphere:change_me_pg_password@localhost:5432/propertysphere';

const pool = new Pool({ connectionString: databaseUrl });

const worker = new Worker(
  'propertysphere-jobs',
  async (job) => {
    const { jobId, notificationId } = job.data as { jobId?: string; notificationId?: string };
    logger.info({ queueJobId: job.id, jobType: job.name, jobId }, 'Processing background job');

    if (jobId) {
      await pool.query(
        `UPDATE background_jobs SET status = 'processing', attempts = attempts + 1, updated_at = NOW() WHERE id = $1`,
        [jobId]
      );
    }

    if (job.name === 'send_notification' && notificationId) {
      await pool.query(`UPDATE notifications SET status = 'sent' WHERE id = $1`, [notificationId]);
    } else if (job.name === 'refresh_overdue_rents') {
      await pool.query(
        `UPDATE rent_schedules
         SET status = 'overdue',
             late_fee = CASE WHEN late_fee = 0 THEN 1000 ELSE late_fee END,
             updated_at = NOW()
         WHERE status IN ('due', 'upcoming') AND due_date < CURRENT_DATE`
      );
    }

    if (jobId) {
      await pool.query(
        `UPDATE background_jobs SET status = 'completed', last_error = NULL, updated_at = NOW() WHERE id = $1`,
        [jobId]
      );
    }
  },
  { connection: { url: redisUrl } }
);

worker.on('failed', async (job, err) => {
  logger.error({ jobId: job?.id, err: err.message }, 'Background worker job failed');
  const dbJobId = (job?.data as { jobId?: string } | undefined)?.jobId;
  if (dbJobId) {
    await pool.query(
      `UPDATE background_jobs SET status = 'failed', last_error = $2, updated_at = NOW() WHERE id = $1`,
      [dbJobId, err.message]
    );
  }
});

const shutdown = async () => {
  logger.info('Shutting down PropertySphere worker...');
  await worker.close();
  await pool.end();
  process.exit(0);
};

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);

logger.info({ redisUrl }, 'PropertySphere BullMQ worker started');
