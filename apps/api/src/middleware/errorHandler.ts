import { NextFunction, Request, Response } from 'express';
import { ZodError } from 'zod';
import { AppError } from '../utils/errors.js';
import { logger } from '../utils/logger.js';

export function errorHandler(err: unknown, req: Request, res: Response, _next: NextFunction) {
  const requestId = res.locals.requestId || null;

  if (err instanceof AppError) {
    return res.status(err.statusCode).json({
      success: false,
      error: {
        code: err.code,
        message: err.message,
        ...(err.details ? { details: err.details } : {}),
      },
      requestId,
    });
  }

  if (err instanceof ZodError) {
    return res.status(400).json({
      success: false,
      error: {
        code: 'VALIDATION_ERROR',
        message: 'Request validation failed',
        details: err.issues.map((i) => ({ path: i.path.join('.'), message: i.message })),
      },
      requestId,
    });
  }

  const pgErr = err as { code?: string; message?: string; constraint?: string };
  if (pgErr?.code === '23505') {
    return res.status(409).json({
      success: false,
      error: {
        code: 'DUPLICATE_RECORD',
        message: 'A conflicting active record already exists',
        details: { constraint: pgErr.constraint || 'unique_violation' },
      },
      requestId,
    });
  }

  if (pgErr?.code === '23P01') {
    return res.status(409).json({
      success: false,
      error: {
        code: 'OVERLAPPING_ACTIVE_LEASE',
        message: pgErr.message || 'Unit already has an overlapping active lease',
      },
      requestId,
    });
  }

  if (pgErr?.code === '23503' || pgErr?.code === '23514') {
    return res.status(400).json({
      success: false,
      error: {
        code: 'DATA_INTEGRITY_ERROR',
        message: 'Invalid reference or constraint violation',
      },
      requestId,
    });
  }

  logger.error({ err, requestId, path: req.originalUrl }, 'Unhandled API error');

  return res.status(500).json({
    success: false,
    error: {
      code: 'INTERNAL_SERVER_ERROR',
      message: 'An unexpected error occurred. Please reference the request ID if contacting support.',
    },
    requestId,
  });
}
