process.env.DB_ENGINE = 'pglite';
process.env.PGLITE_DATA_DIR = 'memory://';
process.env.REDIS_ENABLED = 'false';
process.env.NODE_ENV = 'test';

import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { closeDb } from '../src/db/client.js';
import { seedDatabase, SEEDED_IDS } from '../src/db/seed.js';
import { signWebhookPayload } from '../src/services/integrations/esign.adapter.js';

const app = createApp();

async function loginAs(email: string, password: string) {
  const res = await request(app).post('/api/v1/auth/login').send({ email, password });
  expect(res.status).toBe(200);
  return res.body.data as {
    accessToken: string;
    refreshToken: string;
    user: { id: string; role: string; email: string };
  };
}

describe('PropertySphere Core API, RBAC, Lifecycle & Incident Tests', () => {
  let ownerToken = '';
  let brokerToken = '';
  let prospectToken = '';
  let tenantToken = '';
  let facilityToken = '';
  let adminToken = '';

  beforeAll(async () => {
    await seedDatabase();
    ownerToken = (await loginAs('owner@propertysphere.io', 'Owner#Sphere2026')).accessToken;
    brokerToken = (await loginAs('broker@propertysphere.io', 'Broker#Sphere2026')).accessToken;
    prospectToken = (await loginAs('prospect@propertysphere.io', 'Prospect#Sphere2026')).accessToken;
    tenantToken = (await loginAs('tenant@propertysphere.io', 'Tenant#Sphere2026')).accessToken;
    facilityToken = (await loginAs('facility@propertysphere.io', 'Facility#Sphere2026')).accessToken;
    adminToken = (await loginAs('admin@propertysphere.io', 'Admin#Sphere2026')).accessToken;
  });

  afterAll(async () => {
    await closeDb();
  });

  it('serves health, readiness, and metrics endpoints', async () => {
    const health = await request(app).get('/health');
    expect(health.status).toBe(200);
    expect(health.body.status).toBe('ok');

    const ready = await request(app).get('/ready');
    expect(ready.status).toBe(200);
    expect(ready.body.status).toBe('ready');

    const metrics = await request(app).get('/metrics');
    expect(metrics.status).toBe(200);
    expect(metrics.body.requestsTotal).toBeGreaterThan(0);
  });

  it('rotates refresh tokens and rejects reused revoked refresh tokens', async () => {
    const login = await loginAs('prospect@propertysphere.io', 'Prospect#Sphere2026');
    const refreshed = await request(app)
      .post('/api/v1/auth/refresh')
      .send({ refreshToken: login.refreshToken });
    expect(refreshed.status).toBe(200);
    expect(refreshed.body.data.accessToken).toBeTruthy();

    // Replay old refresh token must fail
    const replay = await request(app)
      .post('/api/v1/auth/refresh')
      .send({ refreshToken: login.refreshToken });
    expect(replay.status).toBe(401);
  });

  it('enforces property ownership authorization when adding units', async () => {
    const forbidden = await request(app)
      .post(`/api/v1/properties/${SEEDED_IDS.properties.aurelia}/units`)
      .set('Authorization', `Bearer ${brokerToken}`)
      .send({
        unitNumber: '999',
        floor: 9,
        bedrooms: 2,
        bathrooms: 2,
        areaSqft: 1200,
        monthlyRent: 55000,
        securityDeposit: 165000,
        furnishing: 'semi_furnished',
      });
    expect(forbidden.status).toBe(403);
  });

  it('blocks duplicate active rental applications from the same applicant on the same unit', async () => {
    // Prospect already has an active seeded application for aurelia402
    const dup = await request(app)
      .post('/api/v1/applications')
      .set('Authorization', `Bearer ${prospectToken}`)
      .send({
        listingId: SEEDED_IDS.listings.aurelia402,
        monthlyIncome: 340000,
        employerName: 'Athena Cloud Systems Pvt Ltd',
        occupantsCount: 2,
        desiredStartDate: '2027-01-01',
        desiredTermMonths: 12,
      });
    expect(dup.status).toBe(409);
    expect(dup.body.error.code).toBe('DUPLICATE_APPLICATION');
  });

  it('enforces full lifecycle: application approval -> sandbox sign -> activation -> overlapping lease blocked', async () => {
    // 1. Register a fresh prospective tenant
    const reg = await request(app).post('/api/v1/auth/register').send({
      email: 'fresh.applicant@propertysphere.io',
      password: 'FreshUser#2026',
      fullName: 'Devika Sharma',
      role: 'prospective_tenant',
    });
    expect(reg.status).toBe(201);
    const freshToken = reg.body.data.accessToken;
    const freshUserId = reg.body.data.user.id;

    // 2. Submit application for Veridian V-01
    const appRes = await request(app)
      .post('/api/v1/applications')
      .set('Authorization', `Bearer ${freshToken}`)
      .send({
        listingId: SEEDED_IDS.listings.veridian101,
        monthlyIncome: 550000,
        employerName: 'Horizon Labs',
        occupantsCount: 3,
        desiredStartDate: '2027-01-01',
        desiredTermMonths: 12,
      });
    expect(appRes.status).toBe(201);
    const applicationId = appRes.body.data.id;

    // 3. Cannot draft lease before approval
    const prematureDraft = await request(app)
      .post('/api/v1/leases')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({
        applicationId,
        unitId: SEEDED_IDS.units.veridian101,
        tenantId: freshUserId,
        startDate: '2027-01-01',
        endDate: '2027-12-31',
        monthlyRent: 145000,
        securityDeposit: 435000,
      });
    expect(prematureDraft.status).toBe(400);
    expect(prematureDraft.body.error.code).toBe('APPLICATION_NOT_APPROVED');

    // 4. Approve application as Owner
    const approve = await request(app)
      .patch(`/api/v1/applications/${applicationId}/status`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ status: 'approved', decisionReason: 'Income verified' });
    expect(approve.status).toBe(200);

    // 5. Draft lease
    const draft = await request(app)
      .post('/api/v1/leases')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({
        applicationId,
        unitId: SEEDED_IDS.units.veridian101,
        tenantId: freshUserId,
        startDate: '2027-01-01',
        endDate: '2027-12-31',
        monthlyRent: 145000,
        securityDeposit: 435000,
      });
    expect(draft.status).toBe(201);
    const leaseId = draft.body.data.id;

    // 6. Activation must fail before both signatures are completed
    const prematureActivate = await request(app)
      .post(`/api/v1/leases/${leaseId}/activate`)
      .set('Authorization', `Bearer ${ownerToken}`);
    expect(prematureActivate.status).toBe(400);
    expect(prematureActivate.body.error.code).toBe('CONTRACT_SIGNATURES_INCOMPLETE');

    // 7. Tenant and Owner sign in sandbox
    const signT = await request(app)
      .post(`/api/v1/leases/${leaseId}/sign`)
      .set('Authorization', `Bearer ${freshToken}`);
    expect(signT.status).toBe(200);

    const signO = await request(app)
      .post(`/api/v1/leases/${leaseId}/sign`)
      .set('Authorization', `Bearer ${ownerToken}`);
    expect(signO.status).toBe(200);

    // 8. Activate lease
    const activate = await request(app)
      .post(`/api/v1/leases/${leaseId}/activate`)
      .set('Authorization', `Bearer ${ownerToken}`);
    expect(activate.status).toBe(200);
    expect(activate.body.data.status).toBe('active');

    // 9. Attempt overlapping second lease on the same unit -> MUST fail with 409 OVERLAPPING_ACTIVE_LEASE
    const secondDraft = await request(app)
      .post('/api/v1/leases')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({
        unitId: SEEDED_IDS.units.veridian101,
        tenantId: SEEDED_IDS.users.prospectiveTenant,
        startDate: '2027-06-01',
        endDate: '2028-05-31',
        monthlyRent: 150000,
        securityDeposit: 450000,
      });
    expect(secondDraft.status).toBe(201);
    const secondLeaseId = secondDraft.body.data.id;

    await request(app)
      .post(`/api/v1/leases/${secondLeaseId}/sign`)
      .set('Authorization', `Bearer ${prospectToken}`);
    await request(app)
      .post(`/api/v1/leases/${secondLeaseId}/sign`)
      .set('Authorization', `Bearer ${ownerToken}`);

    const overlappingActivate = await request(app)
      .post(`/api/v1/leases/${secondLeaseId}/activate`)
      .set('Authorization', `Bearer ${ownerToken}`);
    expect(overlappingActivate.status).toBe(409);
    expect(overlappingActivate.body.error.code).toBe('OVERLAPPING_ACTIVE_LEASE');
  });

  it('prevents rent overpayment, supports idempotent payments, and validates webhooks', async () => {
    const schedules = await request(app)
      .get('/api/v1/rent-schedules')
      .set('Authorization', `Bearer ${tenantToken}`);
    expect(schedules.status).toBe(200);
    const decItem = schedules.body.data.find((s: { billing_period: string }) => s.billing_period === '2026-12');
    expect(decItem).toBeTruthy();

    // Overpayment mismatch
    const mismatch = await request(app)
      .post('/api/v1/payments/pay-rent')
      .set('Authorization', `Bearer ${tenantToken}`)
      .set('Idempotency-Key', 'idem-mismatch-001')
      .send({ rentScheduleId: decItem.id, amount: 999999 });
    expect(mismatch.status).toBe(400);
    expect(mismatch.body.error.code).toBe('PAYMENT_AMOUNT_MISMATCH');

    // Simulated card failure path
    const failedPay = await request(app)
      .post('/api/v1/payments/pay-rent')
      .set('Authorization', `Bearer ${tenantToken}`)
      .set('Idempotency-Key', 'idem-fail-001')
      .send({ rentScheduleId: decItem.id, amount: 68000, simulateFailure: true });
    expect(failedPay.status).toBe(402);

    // Successful payment + idempotent retry
    const pay1 = await request(app)
      .post('/api/v1/payments/pay-rent')
      .set('Authorization', `Bearer ${tenantToken}`)
      .set('Idempotency-Key', 'idem-dec-2026-001')
      .send({ rentScheduleId: decItem.id, amount: 68000 });
    expect(pay1.status).toBe(201);
    expect(pay1.body.data.deduplicated).toBe(false);

    const pay2 = await request(app)
      .post('/api/v1/payments/pay-rent')
      .set('Authorization', `Bearer ${tenantToken}`)
      .set('Idempotency-Key', 'idem-dec-2026-001')
      .send({ rentScheduleId: decItem.id, amount: 68000 });
    expect(pay2.status).toBe(200);
    expect(pay2.body.data.deduplicated).toBe(true);

    // Webhook HMAC verification
    const badSig = await request(app)
      .post('/api/v1/payments/webhook')
      .set('X-Webhook-Signature', 'deadbeef')
      .send({ eventId: 'evt_1', eventType: 'payment.succeeded' });
    expect(badSig.status).toBe(401);

    const body = { eventId: 'evt_valid_1', eventType: 'payment.succeeded' };
    const sig = signWebhookPayload(JSON.stringify(body));
    const goodSig = await request(app)
      .post('/api/v1/payments/webhook')
      .set('X-Webhook-Signature', sig)
      .send(body);
    expect(goodSig.status).toBe(200);
  });

  it('prevents unauthorized document exposure (IDOR) and allows lease parties with signed URLs', async () => {
    const docId = 'ffffffff-ffff-4fff-8fff-ffffffffff01';

    // Prospective tenant cannot access active tenant's lease document
    const forbidden = await request(app)
      .post(`/api/v1/documents/${docId}/signed-url`)
      .set('Authorization', `Bearer ${prospectToken}`);
    expect(forbidden.status).toBe(403);

    // Active tenant can generate signed URL and download
    const signed = await request(app)
      .post(`/api/v1/documents/${docId}/signed-url`)
      .set('Authorization', `Bearer ${tenantToken}`);
    expect(signed.status).toBe(200);
    const dlUrl = signed.body.data.downloadUrl as string;

    const dl = await request(app).get(dlUrl);
    expect(dl.status).toBe(200);
    expect(dl.text).toContain('PROPERTYSPHERE RESIDENTIAL LEASE AGREEMENT');
  });

  it('enforces maintenance tenant unit scoping and facility manager status updates', async () => {
    // Active tenant cannot open ticket for unit 402 (not their leased unit)
    const wrongUnit = await request(app)
      .post('/api/v1/maintenance')
      .set('Authorization', `Bearer ${tenantToken}`)
      .send({
        unitId: SEEDED_IDS.units.aurelia402,
        category: 'electrical',
        priority: 'medium',
        title: 'Lobby lighting flicker',
        description: 'Corridor LED fixture flickering intermittently.',
      });
    expect(wrongUnit.status).toBe(403);

    // Active tenant opens ticket for leased unit 301
    const created = await request(app)
      .post('/api/v1/maintenance')
      .set('Authorization', `Bearer ${tenantToken}`)
      .send({
        unitId: SEEDED_IDS.units.aurelia301,
        category: 'electrical',
        priority: 'high',
        title: 'Kitchen GFI outlet tripped',
        description: 'Breaker trips when espresso machine connects.',
      });
    expect(created.status).toBe(201);

    // Facility manager updates cost and resolves ticket
    const resolved = await request(app)
      .patch(`/api/v1/maintenance/${created.body.data.id}`)
      .set('Authorization', `Bearer ${facilityToken}`)
      .send({ status: 'resolved', actualCost: 1250, note: 'Replaced 16A GFCI module' });
    expect(resolved.status).toBe(200);
    expect(resolved.body.data.status).toBe('resolved');
  });

  it('passes all incident diagnostic integrity checks via admin console', async () => {
    const diag = await request(app)
      .get('/api/v1/admin/incidents/diagnostics')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(diag.status).toBe(200);
    expect(diag.body.data.invariants.noOverlappingActiveLeases).toBe(true);
    expect(diag.body.data.invariants.availabilityMatchesActiveLeases).toBe(true);
    expect(diag.body.data.invariants.noDuplicateActiveApplications).toBe(true);
    expect(diag.body.data.invariants.noRentPaymentOverflows).toBe(true);
  });
});
