import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { env } from '../../config/env.js';

export function storeObject(storageKey: string, content: Buffer | string): { key: string; sizeBytes: number } {
  const safeKey = path.basename(storageKey).replace(/[^a-zA-Z0-9._-]/g, '_');
  fs.mkdirSync(env.storageLocalDir, { recursive: true });
  const target = path.resolve(env.storageLocalDir, safeKey);
  if (!target.startsWith(path.resolve(env.storageLocalDir))) {
    throw new Error('Invalid storage path');
  }
  const buf = typeof content === 'string' ? Buffer.from(content, 'utf-8') : content;
  fs.writeFileSync(target, buf);
  return { key: safeKey, sizeBytes: buf.byteLength };
}

export function readStoredObject(storageKey: string): Buffer | null {
  const safeKey = path.basename(storageKey);
  const target = path.resolve(env.storageLocalDir, safeKey);
  if (!target.startsWith(path.resolve(env.storageLocalDir))) {
    return null;
  }
  if (!fs.existsSync(target)) return null;
  return fs.readFileSync(target);
}

export function createSignedDocumentToken(documentId: string, userId: string, ttlSeconds = 300): string {
  const exp = Math.floor(Date.now() / 1000) + ttlSeconds;
  const payload = `${documentId}:${userId}:${exp}`;
  const sig = crypto.createHmac('sha256', env.storageSigningSecret).update(payload).digest('hex');
  return Buffer.from(`${payload}:${sig}`).toString('base64url');
}

export function verifySignedDocumentToken(token: string, documentId: string): { valid: boolean; userId?: string } {
  try {
    const decoded = Buffer.from(token, 'base64url').toString('utf-8');
    const [docId, userId, expStr, sig] = decoded.split(':');
    if (docId !== documentId) return { valid: false };
    if (Number(expStr) < Math.floor(Date.now() / 1000)) return { valid: false };
    const expected = crypto
      .createHmac('sha256', env.storageSigningSecret)
      .update(`${docId}:${userId}:${expStr}`)
      .digest('hex');
    const valid = crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected));
    return valid ? { valid: true, userId } : { valid: false };
  } catch {
    return { valid: false };
  }
}
