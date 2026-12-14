import { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { ForbiddenError, UnauthorizedError } from '../utils/errors.js';

export type UserRole =
  | 'owner'
  | 'broker'
  | 'prospective_tenant'
  | 'active_tenant'
  | 'facility_manager'
  | 'admin';

export interface AuthUser {
  id: string;
  email: string;
  role: UserRole;
  fullName: string;
}

declare global {
  namespace Express {
    interface Request {
      user?: AuthUser;
    }
  }
}

export function authenticate(req: Request, _res: Response, next: NextFunction) {
  const header = req.header('authorization');
  const token = header?.startsWith('Bearer ') ? header.slice(7).trim() : null;
  if (!token) {
    return next(new UnauthorizedError('Missing bearer access token'));
  }

  try {
    const payload = jwt.verify(token, env.jwtAccessSecret) as jwt.JwtPayload & {
      sub: string;
      email: string;
      role: UserRole;
      fullName: string;
    };
    req.user = {
      id: payload.sub,
      email: payload.email,
      role: payload.role,
      fullName: payload.fullName,
    };
    return next();
  } catch {
    return next(new UnauthorizedError('Invalid or expired access token'));
  }
}

export function optionalAuthenticate(req: Request, _res: Response, next: NextFunction) {
  const header = req.header('authorization');
  const token = header?.startsWith('Bearer ') ? header.slice(7).trim() : null;
  if (!token) return next();

  try {
    const payload = jwt.verify(token, env.jwtAccessSecret) as jwt.JwtPayload & {
      sub: string;
      email: string;
      role: UserRole;
      fullName: string;
    };
    req.user = {
      id: payload.sub,
      email: payload.email,
      role: payload.role,
      fullName: payload.fullName,
    };
  } catch {
    // Ignore invalid optional token for public endpoints
  }
  return next();
}

export function requireRole(...roles: UserRole[]) {
  return (req: Request, _res: Response, next: NextFunction) => {
    if (!req.user) {
      return next(new UnauthorizedError('Authentication required'));
    }
    if (!roles.includes(req.user.role)) {
      return next(
        new ForbiddenError(`Role '${req.user.role}' is not permitted to perform this action`)
      );
    }
    return next();
  };
}
