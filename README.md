# PropertySphere — Property Listings, Rental Lifecycle & Facility Management Platform

PropertySphere is an end-to-end real estate portfolio, leasing, and facility operations platform spanning discovery, geospatial neighborhood search, guided site visits, underwriting applications, lease execution, automated rent schedules, security deposit escrow, maintenance workflows, and portfolio financial analytics.

## Repository Layout
- `apps/web` — Responsive Next.js App Router frontend (Home, Residences & Geo-Search, Listing Dossier, Owner Portal, Broker CRM, Tenant Hub, Lease Center, Payments & Deposits, Maintenance Desk, Document Vault, Analytics, Admin Console)
- `apps/api` — Modular Express.js REST API, JWT + Refresh Token rotation, RBAC + resource ownership policies, transactional lifecycle engine, OpenAPI Swagger UI (`/api/docs`)
- `apps/analytics` — Python FastAPI microservice for portfolio occupancy, rental yield, arrears aging, valuation bands, and Haversine geospatial search
- `apps/worker` — BullMQ background worker for notification delivery and overdue rent schedule sweeps
- `db/migrations` — PostgreSQL schema with constraints, partial unique indexes, and overlap-prevention trigger
- `docs/` — Architecture diagrams, OpenAPI specification, Postman collection, deployment guide, and incident simulation playbook
- `infra/` — Nginx reverse proxy and PostgreSQL backup/restore scripts

## Local Setup & Running
1. Copy environment template:
   ```bash
   cp .env.example .env
   ```
2. Install Node dependencies:
   ```bash
   npm install
   ```
3. Run database migrations & seed synthetic accounts and portfolio data:
   ```bash
   npm run db:migrate
   npm run db:seed
   ```
4. Start services (in separate terminals):
   ```bash
   # Core API (port 4000, Swagger UI at http://localhost:4000/api/docs)
   npm run dev:api

   # Python Analytics & Geo Engine (port 8000)
   cd apps/analytics && python -m uvicorn app.main:app --port 8000

   # Web Frontend (port 3000)
   npm run dev:web
   ```
5. Or run the full containerized stack with PostgreSQL, Redis, Nginx, API, Analytics, Worker, and Web:
   ```bash
   docker compose up --build
   ```

## Automated Tests
- API & Lifecycle Integration Suite: `npm run test:api`
- Python Analytics & Geospatial Suite: `cd apps/analytics && python -m pytest -v`
- Typechecks: `npm run lint`
