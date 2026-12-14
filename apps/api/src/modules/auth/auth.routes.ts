import crypto from 'node:crypto';
import { Router } from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { v4 as uuidv4 } from 'uuid';
import { z } from 'zod';
import { env } from '../../config/env.js';
import { query } from '../../db/client.js';
import { authenticate, UserRole } from '../../middleware/auth.js';
import { recordAuditLog } from '../../services/audit.service.js';
import { ConflictError, UnauthorizedError } from '../../utils/errors.js';
import { sendSuccess } from '../../utils/response.js';

const router = Router();

const registerSchema = z.object({
  email: z.string().email().max(180),
  password: z.string().min(8).max(128),
  fullName: z.string().min(2).max(120),
  phone: z.string().min(6).max(30).optional(),
  role: z.enum(['prospective_tenant', 'owner', 'broker']).default('prospective_tenant'),
});

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});

const refreshSchema = z.object({
  refreshToken: z.string().min(10),
});

function hashToken(raw: string): string {
  return crypto.createHash('sha256').update(raw).digest('hex');
}

function signAccessToken(user: { id: string; email: string; role: UserRole; full_name: string }) {
  return jwt.sign(
    {
      sub: user.id,
      email: user.email,
      role: user.role,
      fullName: user.full_name,
    },
    env.jwtAccessSecret,
    { expiresIn: env.jwtAccessTtl as jwt.SignOptions['expiresIn'] }
  );
}

async function issueTokens(user: { id: string; email: string; role: UserRole; full_name: string }) {
  const accessToken = signAccessToken(user);
  const rawRefresh = `${uuidv4()}.${crypto.randomBytes(24).toString('hex')}`;
  const expiresAt = new Date(Date.now() + env.jwtRefreshTtlDays * 24 * 60 * 60 * 1000);

  await query(
    `INSERT INTO refresh_tokens (id, user_id, token_hash, expires_at)
     VALUES ($1, $2, $3, $4)`,
    [uuidv4(), user.id, hashToken(rawRefresh), expiresAt.toISOString()]
  );

  return { accessToken, refreshToken: rawRefresh, expiresIn: env.jwtAccessTtl };
}

router.post('/register', async (req, res, next) => {
  try {
    const input = registerSchema.parse(req.body);
    const normalizedEmail = input.email.trim().toLowerCase();

    const existing = await query<{ id: string }>('SELECT id FROM users WHERE email = $1', [normalizedEmail]);
    if (existing.rows.length > 0) {
      throw new ConflictError('An account with this email already exists', 'EMAIL_EXISTS');
    }

    const userId = uuidv4();
    const passwordHash = await bcrypt.hash(input.password, 10);

    const inserted = await query<{
      id: string;
      email: string;
      full_name: string;
      phone: string | null;
      role: UserRole;
      status: string;
    }>(
      `INSERT INTO users (id, email, password_hash, full_name, phone, role)
       VALUES ($1, $2, $3, $4, $5, $6)
       RETURNING id, email, full_name, phone, role, status`,
      [userId, normalizedEmail, passwordHash, input.fullName.trim(), input.phone || null, input.role]
    );

    const user = inserted.rows[0];
    const tokens = await issueTokens(user);

    await recordAuditLog({
      actorId: user.id,
      actorRole: user.role,
      action: 'user.registered',
      entityType: 'user',
      entityId: user.id,
      requestId: res.locals.requestId,
    });

    return sendSuccess(
      res,
      {
        user: {
          id: user.id,
          email: user.email,
          fullName: user.full_name,
          phone: user.phone,
          role: user.role,
        },
        ...tokens,
      },
      201
    );
  } catch (err) {
    return next(err);
  }
});

router.post('/login', async (req, res, next) => {
  try {
    const input = loginSchema.parse(req.body);
    const normalizedEmail = input.email.trim().toLowerCase();

    const result = await query<{
      id: string;
      email: string;
      password_hash: string;
      full_name: string;
      phone: string | null;
      role: UserRole;
      status: string;
    }>('SELECT id, email, password_hash, full_name, phone, role, status FROM users WHERE email = $1', [
      normalizedEmail,
    ]);

    const user = result.rows[0];
    if (!user) {
      throw new UnauthorizedError('Invalid email or password', 'INVALID_CREDENTIALS');
    }
    if (user.status !== 'active') {
      throw new UnauthorizedError('Account is suspended', 'ACCOUNT_SUSPENDED');
    }

    const ok = await bcrypt.compare(input.password, user.password_hash);
    if (!ok) {
      throw new UnauthorizedError('Invalid email or password', 'INVALID_CREDENTIALS');
    }

    const tokens = await issueTokens(user);

    await recordAuditLog({
      actorId: user.id,
      actorRole: user.role,
      action: 'user.logged_in',
      entityType: 'user',
      entityId: user.id,
      requestId: res.locals.requestId,
    });

    return sendSuccess(res, {
      user: {
        id: user.id,
        email: user.email,
        fullName: user.full_name,
        phone: user.phone,
        role: user.role,
      },
      ...tokens,
    });
  } catch (err) {
    return next(err);
  }
});

router.post('/refresh', async (req, res, next) => {
  try {
    const { refreshToken } = refreshSchema.parse(req.body);
    const tokenHash = hashToken(refreshToken);

    const existing = await query<{
      id: string;
      user_id: string;
      expires_at: string;
      revoked_at: string | null;
    }>('SELECT id, user_id, expires_at, revoked_at FROM refresh_tokens WHERE token_hash = $1', [tokenHash]);

    const record = existing.rows[0];
    if (!record || record.revoked_at || new Date(record.expires_at).getTime() < Date.now()) {
      throw new UnauthorizedError('Refresh token is invalid or expired', 'INVALID_REFRESH_TOKEN');
    }

    // Rotate refresh token
    await query('UPDATE refresh_tokens SET revoked_at = NOW() WHERE id = $1', [record.id]);

    const userRes = await query<{ id: string; email: string; full_name: string; role: UserRole; status: string }>(
      'SELECT id, email, full_name, role, status FROM users WHERE id = $1',
      [record.user_id]
    );
    const user = userRes.rows[0];
    if (!user || user.status !== 'active') {
      throw new UnauthorizedError('User not active');
    }

    const tokens = await issueTokens(user);
    return sendSuccess(res, tokens);
  } catch (err) {
    return next(err);
  }
});

router.post('/logout', authenticate, async (req, res, next) => {
  try {
    const rawRefresh = typeof req.body?.refreshToken === 'string' ? req.body.refreshToken : null;
    if (rawRefresh) {
      await query('UPDATE refresh_tokens SET revoked_at = NOW() WHERE token_hash = $1 AND user_id = $2', [
        hashToken(rawRefresh),
        req.user!.id,
      ]);
    } else {
      await query('UPDATE refresh_tokens SET revoked_at = NOW() WHERE user_id = $1 AND revoked_at IS NULL', [
        req.user!.id,
      ]);
    }
    return sendSuccess(res, { loggedOut: true });
  } catch (err) {
    return next(err);
  }
});

router.get('/me', authenticate, async (req, res, next) => {
  try {
    const result = await query<{
      id: string;
      email: string;
      full_name: string;
      phone: string | null;
      role: UserRole;
      status: string;
      created_at: string;
    }>('SELECT id, email, full_name, phone, role, status, created_at FROM users WHERE id = $1', [req.user!.id]);

    const u = result.rows[0];
    if (!u) throw new UnauthorizedError('User account no longer exists');

    return sendSuccess(res, {
      id: u.id,
      email: u.email,
      fullName: u.full_name,
      phone: u.phone,
      role: u.role,
      status: u.status,
      createdAt: u.created_at,
    });
  } catch (err) {
    return next(err);
  }
});

export default router;
