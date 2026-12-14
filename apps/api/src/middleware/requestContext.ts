import { NextFunction, Request, Response } from 'express';
import { v4 as uuidv4 } from 'uuid';
import { logger } from '../utils/logger.js';

export const metricsState = {
  requestsTotal: 0,
  errorsTotal: 0,
  totalLatencyMs: 0,
  byStatus: new Map<number, number>(),
};

export function requestContext(req: Request, res: Response, next: NextFunction) {
  const incomingId = req.header('x-request-id');
  const requestId = incomingId && incomingId.trim().length > 0 ? incomingId.trim() : uuidv4();
  res.locals.requestId = requestId;
  res.setHeader('X-Request-Id', requestId);

  const start = performance.now();
  metricsState.requestsTotal += 1;

  res.on('finish', () => {
    const durationMs = Math.round((performance.now() - start) * 100) / 100;
    metricsState.totalLatencyMs += durationMs;
    metricsState.byStatus.set(res.statusCode, (metricsState.byStatus.get(res.statusCode) || 0) + 1);
    if (res.statusCode >= 500) {
      metricsState.errorsTotal += 1;
    }

    logger.info(
      {
        requestId,
        method: req.method,
        path: req.originalUrl,
        statusCode: res.statusCode,
        durationMs,
        userId: req.user?.id,
      },
      'HTTP request completed'
    );
  });

  next();
}
