import { createApp } from './app.js';
import { env } from './config/env.js';
import { closeDb } from './db/client.js';
import { seedDatabase } from './db/seed.js';
import { closeQueue, initRedisAndQueue } from './services/queue.service.js';
import { logger } from './utils/logger.js';

async function bootstrap() {
  await seedDatabase();
  initRedisAndQueue();

  const app = createApp();
  const server = app.listen(env.port, () => {
    logger.info({ port: env.port, dbEngine: env.dbEngine }, 'PropertySphere API listening');
  });

  const shutdown = async (signal: string) => {
    logger.info({ signal }, 'Graceful shutdown initiated');
    server.close(async () => {
      await closeQueue();
      await closeDb();
      logger.info('Clean shutdown complete');
      process.exit(0);
    });
    setTimeout(() => process.exit(1), 10000).unref();
  };

  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
}

bootstrap().catch((err) => {
  logger.error({ err }, 'Failed to start PropertySphere API');
  process.exit(1);
});
