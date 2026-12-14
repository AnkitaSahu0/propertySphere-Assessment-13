# Incident Simulation & Root-Cause Playbook (Assessment 15)

All 5 required incident scenarios are enforced through database constraints, transactional locking, and automated regression tests (`apps/api/tests/lifecycle.test.ts` and `GET /api/v1/admin/incidents/diagnostics`).

| # | Incident Scenario | Root Cause & Prevention Mechanism | Regression Verification |
|---|---|---|---|
| 1 | **Incorrect Unit Availability** | Unit occupancy updated out-of-band without an active lease. Fixed by coupling `unit.occupancy_status` updates inside the `activate`/`terminate` lease transaction and checking `availabilityMatchesActiveLeases` in `/admin/incidents/diagnostics`. | Verified in `lifecycle.test.ts` and diagnostics API. |
| 2 | **Duplicate Rental Application** | Concurrent double-click or replay submits multiple active applications for the same `(unit_id, applicant_id)`. Prevented by application pre-check (`409 DUPLICATE_APPLICATION`) + PostgreSQL partial unique index `idx_unique_active_application`. | Tested in `blocks duplicate active rental applications`. |
| 3 | **Rent Payment Mismatch / Double Charge** | Retried payment request or forged amount exceeds scheduled rent balance. Prevented via mandatory `Idempotency-Key` deduplication and transactional row-lock balance validation (`400 PAYMENT_AMOUNT_MISMATCH`). | Tested in `prevents rent overpayment, supports idempotent payments`. |
| 4 | **Unauthorized Document Exposure (IDOR)** | Direct document ID enumeration by non-party users. Prevented by `canAccessDocument()` ownership/lease/visibility policy check and short-lived HMAC signed tokens. | Tested in `prevents unauthorized document exposure (IDOR)`. |
| 5 | **Failed / Overlapping Lease Activation** | Activating a lease before contract signatures complete or activating two overlapping leases on one unit. Prevented by `CONTRACT_SIGNATURES_INCOMPLETE` check, `SELECT ... FOR UPDATE` on `units`, and PostgreSQL `trg_prevent_overlapping_active_leases` trigger (`23P01`). | Tested in `enforces full lifecycle... overlapping lease blocked`. |
