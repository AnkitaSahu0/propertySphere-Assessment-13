import crypto from 'node:crypto';
import { env } from '../../config/env.js';

export interface SandboxPaymentRequest {
  amount: number;
  idempotencyKey: string;
  simulateFailure?: boolean;
}

export interface SandboxPaymentResult {
  provider: string;
  providerReference: string;
  status: 'succeeded' | 'failed';
  failureReason?: string;
}

export async function processSandboxPayment(req: SandboxPaymentRequest): Promise<SandboxPaymentResult> {
  const hash = crypto.createHash('sha256').update(req.idempotencyKey).digest('hex').slice(0, 14);
  if (req.simulateFailure) {
    return {
      provider: 'sandbox_pay',
      providerReference: `sp_fail_${hash}`,
      status: 'failed',
      failureReason: 'Sandbox card issuer declined transaction (simulated failure path)',
    };
  }

  return {
    provider: 'sandbox_pay',
    providerReference: `sp_tx_${hash}`,
    status: 'succeeded',
  };
}

export function verifyPaymentWebhookHmac(rawBody: string, signature: string | undefined): boolean {
  if (!signature) return false;
  const expected = crypto.createHmac('sha256', env.integrationWebhookSecret).update(rawBody).digest('hex');
  if (signature.length !== expected.length) return false;
  return crypto.timingSafeEqual(Buffer.from(signature), Buffer.from(expected));
}
