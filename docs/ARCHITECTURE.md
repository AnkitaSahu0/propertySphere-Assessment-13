# PropertySphere Architecture & Data Design

## 1. Service Boundaries & Ownership
- **Web Frontend (`apps/web`)**: Next.js App Router UI with React Query state and Zod/React Hook Form validation. Renders public discovery and authenticated role workspaces without duplicating business rules.
- **Core Business API (`apps/api`)**: Express.js modular REST API owning authentication, RBAC, resource-level authorization, rental lifecycle state machines, payments/deposits, maintenance tickets, and document access policies.
- **Analytics & Geospatial Service (`apps/analytics`)**: Bounded FastAPI microservice owning portfolio yield/valuation/arrears calculations and Haversine geospatial radius + neighborhood analytics.
- **Async Worker (`apps/worker`)**: BullMQ consumer processing retry-safe notification outbox deliveries and overdue rent schedule sweeps.
- **System of Record**: PostgreSQL (`db/migrations/001_initial_schema.sql`), with local zero-install embedded PostgreSQL (`@electric-sql/pglite`) supported seamlessly for standalone local evaluation.

## 2. System Architecture Diagram

```mermaid
flowchart LR
    Browser["Web Client (Next.js App Router)"] -->|"HTTPS / REST"| Nginx["Nginx Reverse Proxy"]
    Nginx -->|"Static & SSR"| Web["apps/web (:3000)"]
    Nginx -->|"/api/v1/*"| Api["apps/api Express (:4000)"]
    Api -->|"SQL + Transactions + FOR UPDATE"| Pg[("PostgreSQL")]
    Api -->|"Geospatial & Portfolio Analytics"| Py["apps/analytics FastAPI (:8000)"]
    Api -->|"Enqueue Jobs / Cache"| Redis[("Redis / BullMQ")]
    Redis --> Worker["apps/worker"]
    Worker --> Pg
```

## 3. Core Relational Entity-Relationship Diagram

```mermaid
erDiagram
    USERS ||--o{ PROPERTIES : owns
    PROPERTIES ||--o{ UNITS : contains
    UNITS ||--o{ LISTINGS : advertises
    LISTINGS ||--o{ INQUIRIES : receives
    LISTINGS ||--o{ SITE_VISITS : schedules
    LISTINGS ||--o{ APPLICATIONS : accepts
    APPLICATIONS ||--o| LEASES : converts_to
    UNITS ||--o{ LEASES : governed_by
    LEASES ||--o{ RENT_SCHEDULES : bills
    RENT_SCHEDULES ||--o{ PAYMENTS : settles
    LEASES ||--|| DEPOSITS : secures
    UNITS ||--o{ MAINTENANCE_REQUESTS : tracks
    LEASES ||--o{ DOCUMENTS : archives
    LEASES ||--o| SIGNATURE_ENVELOPES : executes
```

## 4. Concurrency & Lease Activation Flow

```mermaid
sequenceDiagram
    participant Owner
    participant API as Express API
    participant DB as PostgreSQL

    Owner->>API: POST /api/v1/leases/:id/activate
    API->>DB: BEGIN TRANSACTION
    API->>DB: SELECT lease FOR UPDATE
    API->>API: Verify tenant & owner sandbox signatures
    API->>DB: SELECT unit FOR UPDATE
    API->>DB: Check overlapping active leases
    alt Overlap found
        DB-->>API: Conflict detected
        API-->>Owner: 409 OVERLAPPING_ACTIVE_LEASE (ROLLBACK)
    else No overlap
        API->>DB: UPDATE lease='active', unit='occupied', listing='leased'
        API->>DB: INSERT monthly rent_schedules + deposit escrow
        API->>DB: COMMIT
        API-->>Owner: 200 Lease Activated
    end
```
