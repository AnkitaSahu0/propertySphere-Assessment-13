import dotenv from 'dotenv';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootEnvPath = path.resolve(__dirname, '../../../../.env');
dotenv.config({ path: rootEnvPath });
dotenv.config();

const isVercel = process.env.VERCEL === '1';

export const env = {
  nodeEnv: process.env.NODE_ENV || 'development',
  isVercel,
  port: Number(process.env.API_PORT || 4000),
  corsOrigins: (process.env.CORS_ORIGINS || 'http://localhost:3000').split(',').map((s) => s.trim()),
  jwtAccessSecret: process.env.JWT_ACCESS_SECRET || 'dev-propertysphere-access-secret-key-2026',
  jwtRefreshSecret: process.env.JWT_REFRESH_SECRET || 'dev-propertysphere-refresh-secret-key-2026',
  jwtAccessTtl: process.env.JWT_ACCESS_TTL || '15m',
  jwtRefreshTtlDays: Number(process.env.JWT_REFRESH_TTL_DAYS || 7),
  dbEngine: (process.env.DB_ENGINE || (process.env.DATABASE_URL && process.env.VERCEL === '1' ? 'postgres' : 'pglite')) as 'postgres' | 'pglite',
  pgliteDataDir:
    process.env.PGLITE_DATA_DIR ||
    (isVercel ? '/tmp/propertysphere-pgdata' : path.resolve(__dirname, '../../../../.data/pgdata')),
  databaseUrl: process.env.DATABASE_URL || 'postgresql://propertysphere:change_me_pg_password@localhost:5432/propertysphere',
  redisEnabled: process.env.REDIS_ENABLED === 'true',
  redisUrl: process.env.REDIS_URL || 'redis://localhost:6379',
  analyticsUrl: process.env.ANALYTICS_URL || 'http://localhost:8000',
  integrationWebhookSecret: process.env.INTEGRATION_WEBHOOK_SECRET || 'dev-webhook-hmac-secret-2026',
  storageLocalDir:
    process.env.STORAGE_LOCAL_DIR ||
    (isVercel ? '/tmp/storage_local' : path.resolve(__dirname, '../../../../storage_local')),
  storageSigningSecret: process.env.STORAGE_SIGNING_SECRET || 'dev-storage-signing-secret-2026',
};
