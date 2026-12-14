import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import compression from 'compression';
import cookieParser from 'cookie-parser';
import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import yaml from 'js-yaml';
import swaggerUi from 'swagger-ui-express';
import { env } from './config/env.js';
import { checkDbHealth } from './db/client.js';
import { errorHandler } from './middleware/errorHandler.js';
import { metricsState, requestContext } from './middleware/requestContext.js';
import adminRoutes from './modules/admin/admin.routes.js';
import analyticsRoutes from './modules/analytics/analytics.routes.js';
import applicationsRoutes from './modules/applications/applications.routes.js';
import authRoutes from './modules/auth/auth.routes.js';
import documentsRoutes from './modules/documents/documents.routes.js';
import inquiriesRoutes from './modules/inquiries/inquiries.routes.js';
import leasesRoutes from './modules/leases/leases.routes.js';
import listingsRoutes from './modules/listings/listings.routes.js';
import maintenanceRoutes from './modules/maintenance/maintenance.routes.js';
import paymentsRoutes from './modules/payments/payments.routes.js';
import propertiesRoutes from './modules/properties/properties.routes.js';
import visitsRoutes from './modules/visits/visits.routes.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export function createApp() {
  const app = express();

  app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }));
  app.use(
    cors({
      origin: (origin, callback) => {
        if (!origin) return callback(null, true);
        if (env.corsOrigins.includes(origin) || origin.endsWith('.vercel.app')) {
          return callback(null, true);
        }
        return callback(null, false);
      },
      credentials: true,
    })
  );
  app.use(compression());
  app.use(express.json({ limit: '2mb' }));
  app.use(cookieParser());
  app.use(requestContext);

  app.get('/health', (_req, res) => {
    res.json({ status: 'ok', service: 'propertysphere-api', timestamp: new Date().toISOString() });
  });

  app.get('/ready', async (_req, res) => {
    const dbOk = await checkDbHealth();
    res.status(dbOk ? 200 : 503).json({
      status: dbOk ? 'ready' : 'degraded',
      checks: { database: dbOk ? 'up' : 'down' },
    });
  });

  app.get('/metrics', (_req, res) => {
    const avgLatencyMs =
      metricsState.requestsTotal > 0
        ? Math.round((metricsState.totalLatencyMs / metricsState.requestsTotal) * 100) / 100
        : 0;
    res.json({
      requestsTotal: metricsState.requestsTotal,
      errorsTotal: metricsState.errorsTotal,
      avgLatencyMs,
      statusBreakdown: Object.fromEntries(metricsState.byStatus),
    });
  });

  // OpenAPI / Swagger UI (Assessment 13)
  const openApiPath = path.resolve(__dirname, '../../../docs/api/openapi.yaml');
  if (fs.existsSync(openApiPath)) {
    const spec = yaml.load(fs.readFileSync(openApiPath, 'utf-8')) as Record<string, unknown>;
    app.use('/api/docs', swaggerUi.serve, swaggerUi.setup(spec));
  }

  // Versioned REST API v1
  app.use('/api/v1/auth', authRoutes);
  app.use('/api/v1/properties', propertiesRoutes);
  app.use('/api/v1/listings', listingsRoutes);
  app.use('/api/v1/inquiries', inquiriesRoutes);
  app.use('/api/v1/visits', visitsRoutes);
  app.use('/api/v1/applications', applicationsRoutes);
  app.use('/api/v1/leases', leasesRoutes);
  app.use('/api/v1', paymentsRoutes);
  app.use('/api/v1/maintenance', maintenanceRoutes);
  app.use('/api/v1/documents', documentsRoutes);
  app.use('/api/v1/analytics', analyticsRoutes);
  app.use('/api/v1', adminRoutes);

  app.use((_req, res) => {
    res.status(404).json({
      success: false,
      error: { code: 'ROUTE_NOT_FOUND', message: 'API route not found' },
      requestId: res.locals.requestId || null,
    });
  });

  app.use(errorHandler);
  return app;
}
