import crypto from 'node:crypto';
import { v4 as uuidv4 } from 'uuid';
import { env } from '../../config/env.js';

export const SANDBOX_ESIGN_NOTICE =
  'SANDBOX NON-BINDING SIGNATURE — TEST ENVIRONMENT ONLY. Does not create a legally binding execution.';

export function createSandboxEnvelope(leaseId: string): {
  externalEnvelopeId: string;
  provider: string;
  status: 'sent';
  sandboxNotice: string;
} {
  return {
    externalEnvelopeId: `env_sbx_${leaseId.slice(0, 8)}_${uuidv4().slice(0, 6)}`,
    provider: 'sandbox_esign',
    status: 'sent',
    sandboxNotice: SANDBOX_ESIGN_NOTICE,
  };
}

export function signWebhookPayload(rawPayload: string): string {
  return crypto.createHmac('sha256', env.integrationWebhookSecret).update(rawPayload).digest('hex');
}

export function verifyWebhookSignature(rawPayload: string, signatureHeader: string | undefined): boolean {
  if (!signatureHeader) return false;
  const expected = signWebhookPayload(rawPayload);
  if (signatureHeader.length !== expected.length) return false;
  return crypto.timingSafeEqual(Buffer.from(signatureHeader), Buffer.from(expected));
}
