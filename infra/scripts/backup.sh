#!/usr/bin/env bash
set -euo pipefail

BACKUP_DIR="${BACKUP_DIR:-./backups}"
TIMESTAMP="$(date -u +%Y%m%dT%H%M%SZ)"
mkdir -p "$BACKUP_DIR"

echo "Creating compressed PostgreSQL backup..."
docker compose exec -T postgres pg_dump -U propertysphere -Fc propertysphere > "${BACKUP_DIR}/propertysphere_${TIMESTAMP}.dump"
echo "Backup saved to ${BACKUP_DIR}/propertysphere_${TIMESTAMP}.dump"
