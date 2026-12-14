# Deployment & Operations Guide

## Environment Separation
- **Local Development**: `DB_ENGINE=pglite` (or local PostgreSQL) with `REDIS_ENABLED=false` allows immediate execution with zero external infrastructure.
- **Staging & Production**: `DB_ENGINE=postgres` + `REDIS_ENABLED=true` orchestrated via `docker-compose.yml`, placing PostgreSQL and Redis on an isolated `internal_net` bridge network behind Nginx.

## Security Controls
- Secrets are injected strictly at runtime via environment variables (`.env` is gitignored; `.env.example` contains placeholders only).
- All containers run as non-root users (`appuser`).
- Nginx sets `X-Frame-Options`, `X-Content-Type-Options`, and `Referrer-Policy` headers; TLS termination is attached at the cloud load balancer or Certbot/Nginx HTTPS server block.

## Backup & Restore Validation
- Create backup: `./infra/scripts/backup.sh`
- Restore & verify: `./infra/scripts/restore.sh ./backups/propertysphere_<timestamp>.dump`
