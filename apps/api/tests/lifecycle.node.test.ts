process.env.DB_ENGINE = 'pglite';
process.env.PGLITE_DATA_DIR = 'memory://';
process.env.REDIS_ENABLED = 'false';
process.env.NODE_ENV = 'test';

import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { closeDb } from '../src/db/client.js';
import { seedDatabase, SEEDED_IDS } from '../src/db/seed.js';
import { signWebhookPayload } from '../src/services/integrations/esign.adapter.js';

const app = createApp();

async function loginAs(email: string, password: string) {
  const res = await request(app).post('/api/v1/auth/login').send({ email, password });
  assert.equal(res.status, 200);
  return res.body.data as {
    accessToken: string;
    refreshToken: string;
    user: { id: string; role: string; email: string };
  };
}

describe('PropertySphere API, RBAC, Lifecycle & Incident Suite', () => {
  let ownerToken = '';
  let brokerToken = '';
  let prospectToken = '';
  let tenantToken = '';
  let facilityToken = '';
  let adminToken = '';

  before(async () => {
    await seedDatabase();
    ownerToken = (await loginAs('owner@propertysphere.io', 'Owner#Sphere2026')).accessToken;
    brokerToken = (await loginAs('broker@propertysphere.io', 'Broker#Sphere2026')).accessToken;
    prospectToken = (await loginAs('prospect@propertysphere.io', 'Prospect#Sphere2026')).accessToken;
    tenantToken = (await loginAs('tenant@propertysphere.io', 'Tenant#Sphere2026')).accessToken;
    facilityToken = (await loginAs('facility@propertysphere.io', 'Facility#Sphere2026')).accessToken;
    adminToken = (await loginAs('admin@propertysphere.io', 'Admin#Sphere2026')).accessToken;
  });

  after(async () => {
    await closeDb();
  });

  it('serves health, readiness, and metrics endpoints', async () => {
    const health = await request(app).get('/health');
    assert.equal(health.status, 200);
    assert.equal(health.body.status, 'ok');

    const ready = await request(app).get('/ready');
    assert.equal(ready.status, 200);
    assert.equal(ready.body.status, 'ready');

    const metrics = await request(app).get('/metrics');
    assert.equal(metrics.status, 200);
    assert.ok(metrics.body.requestsTotal > 0);
  });

  it('rotates refresh tokens and rejects reused revoked tokens', async () => {
    const login = await loginAs('prospect@propertysphere.io', 'Prospect#Sphere2026');
    const refreshed = await request(app)
      .post('/api/v1/auth/refresh')
      .send({ refreshToken: login.refreshToken });
    assert.equal(refreshed.status, 200);
    assert.ok(refreshed.body.data.accessToken);

    const replay = await request(app)
      .post('/api/v1/auth/refresh')
      .send({ refreshToken: login.refreshToken });
    assert.equal(replay.status, 401);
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
    assert.equal(forbidden.status, 403);
  });

  it('blocks duplicate active rental applications for the same unit', async () => {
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
    assert.equal(dup.status, 409);
    assert.equal(dup.body.error.code, 'DUPLICATE_APPLICATION');
  });

  it('enforces approval -> sandbox signatures -> activation and blocks overlapping active leases', async () => {
    const reg = await request(app).post('/api/v1/auth/register').send({
      email: 'fresh.applicant@propertysphere.io',
      password: 'FreshUser#2026',
      fullName: 'Devika Sharma',
      role: 'prospective_tenant',
    });
    assert.equal(reg.status, 201);
    const freshToken = reg.body.data.accessToken;
    const freshUserId = reg.body.data.user.id;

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
    assert.equal(appRes.status, 201);
    const applicationId = appRes.body.data.id;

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
    assert.equal(prematureDraft.status, 400);
    assert.equal(prematureDraft.body.error.code, 'APPLICATION_NOT_APPROVED');

    const approve = await request(app)
      .patch(`/api/v1/applications/${applicationId}/status`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ status: 'approved', decisionReason: 'Income verified' });
    assert.equal(approve.status, 200);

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
    assert.equal(draft.status, 201);
    const leaseId = draft.body.data.id;

    const prematureActivate = await request(app)
      .post(`/api/v1/leases/${leaseId}/activate`)
      .set('Authorization', `Bearer ${ownerToken}`);
    assert.equal(prematureActivate.status, 400);
    assert.equal(prematureActivate.body.error.code, 'CONTRACT_SIGNATURES_INCOMPLETE');

    const signT = await request(app)
      .post(`/api/v1/leases/${leaseId}/sign`)
      .set('Authorization', `Bearer ${freshToken}`);
    assert.equal(signT.status, 200);

    const signO = await request(app)
      .post(`/api/v1/leases/${leaseId}/sign`)
      .set('Authorization', `Bearer ${ownerToken}`);
    assert.equal(signO.status, 200);

    const activate = await request(app)
      .post(`/api/v1/leases/${leaseId}/activate`)
      .set('Authorization', `Bearer ${ownerToken}`);
    assert.equal(activate.status, 200);
    assert.equal(activate.body.data.status, 'active');

    // Attempt overlapping lease on same unit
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
    assert.equal(secondDraft.status, 201);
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
    assert.equal(overlappingActivate.status, 409);
    assert.equal(overlappingActivate.body.error.code, 'OVERLAPPING_ACTIVE_LEASE');
  });

  it('prevents rent overpayment, deduplicates idempotent payments, and verifies webhooks', async () => {
    const schedules = await request(app)
      .get('/api/v1/rent-schedules')
      .set('Authorization', `Bearer ${tenantToken}`);
    assert.equal(schedules.status, 200);
    const decItem = schedules.body.data.find((s: { billing_period: string }) => s.billing_period === '2026-12');
    assert.ok(decItem);

    const mismatch = await request(app)
      .post('/api/v1/payments/pay-rent')
      .set('Authorization', `Bearer ${tenantToken}`)
      .set('Idempotency-Key', 'idem-mismatch-001')
      .send({ rentScheduleId: decItem.id, amount: 999999 });
    assert.equal(mismatch.status, 400);
    assert.equal(mismatch.body.error.code, 'PAYMENT_AMOUNT_MISMATCH');

    const failedPay = await request(app)
      .post('/api/v1/payments/pay-rent')
      .set('Authorization', `Bearer ${tenantToken}`)
      .set('Idempotency-Key', 'idem-fail-001')
      .send({ rentScheduleId: decItem.id, amount: 68000, simulateFailure: true });
    assert.equal(failedPay.status, 402);

    const pay1 = await request(app)
      .post('/api/v1/payments/pay-rent')
      .set('Authorization', `Bearer ${tenantToken}`)
      .set('Idempotency-Key', 'idem-dec-2026-001')
      .send({ rentScheduleId: decItem.id, amount: 68000 });
    assert.equal(pay1.status, 201);
    assert.equal(pay1.body.data.deduplicated, false);

    const pay2 = await request(app)
      .post('/api/v1/payments/pay-rent')
      .set('Authorization', `Bearer ${tenantToken}`)
      .set('Idempotency-Key', 'idem-dec-2026-001')
      .send({ rentScheduleId: decItem.id, amount: 68000 });
    assert.equal(pay2.status, 200);
    assert.equal(pay2.body.data.deduplicated, true);

    const badSig = await request(app)
      .post('/api/v1/payments/webhook')
      .set('X-Webhook-Signature', 'deadbeef')
      .send({ eventId: 'evt_1', eventType: 'payment.succeeded' });
    assert.equal(badSig.status, 401);

    const body = { eventId: 'evt_valid_1', eventType: 'payment.succeeded' };
    const sig = signWebhookPayload(JSON.stringify(body));
    const goodSig = await request(app)
      .post('/api/v1/payments/webhook')
      .set('X-Webhook-Signature', sig)
      .send(body);
    assert.equal(goodSig.status, 200);
  });

  it('protects documents against IDOR and serves signed URLs to lease parties', async () => {
    const docId = 'ffffffff-ffff-4fff-8fff-ffffffffff01';

    const forbidden = await request(app)
      .post(`/api/v1/documents/${docId}/signed-url`)
      .set('Authorization', `Bearer ${prospectToken}`);
    assert.equal(forbidden.status, 403);

    const signed = await request(app)
      .post(`/api/v1/documents/${docId}/signed-url`)
      .set('Authorization', `Bearer ${tenantToken}`);
    assert.equal(signed.status, 200);
    const dlUrl = signed.body.data.downloadUrl as string;

    const dl = await request(app).get(dlUrl);
    assert.equal(dl.status, 200);
    assert.ok(dl.text.includes('PROPERTYSPHERE RESIDENTIAL LEASE AGREEMENT'));
  });

  it('enforces maintenance unit scoping and facility manager status updates', async () => {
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
    assert.equal(wrongUnit.status, 403);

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
    assert.equal(created.status, 201);

    const resolved = await request(app)
      .patch(`/api/v1/maintenance/${created.body.data.id}`)
      .set('Authorization', `Bearer ${facilityToken}`)
      .send({ status: 'resolved', actualCost: 1250, note: 'Replaced 16A GFCI module' });
    assert.equal(resolved.status, 200);
    assert.equal(resolved.body.data.status, 'resolved');
  });

  it('passes all incident diagnostic integrity checks via admin console', async () => {
    const diag = await request(app)
      .get('/api/v1/admin/incidents/diagnostics')
      .set('Authorization', `Bearer ${adminToken}`);
    assert.equal(diag.status, 200);
    assert.equal(diag.body.data.invariants.noOverlappingActiveLeases, true);
    assert.equal(diag.body.data.invariants.availabilityMatchesActiveLeases, true);
    assert.equal(diag.body.data.invariants.noDuplicateActiveApplications, true);
    assert.equal(diag.body.data.invariants.noRentPaymentOverflows, true);
  });
});
