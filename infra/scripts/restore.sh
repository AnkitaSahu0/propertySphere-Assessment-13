#!/usr/bin/env bash
set -euo pipefail

if [ $# -lt 1 ]; then
  echo "Usage: $0 <path-to-dump-file>"
  exit 1
fi

DUMP_FILE="$1"
echo "Restoring PostgreSQL database from ${DUMP_FILE}..."
cat "$DUMP_FILE" | docker compose exec -T postgres pg_restore -U propertysphere -d propertysphere --clean --if-exists
echo "Database restore complete."
