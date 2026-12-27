#!/usr/bin/env bash
set -euo pipefail

# Restauración (POTENCIALMENTE DESTRUCTIVA en destino). Requiere CONFIRM_RESTORE=YES.
# Uso:
#   CONFIRM_RESTORE=YES ./scripts/restore_db.sh sqlite ./backups/backup.sqlite3 /ruta/db.sqlite3
#   CONFIRM_RESTORE=YES ./scripts/restore_db.sh postgres ./backups/backup.dump "postgres://user:pass@host:5432/dbname"

if [ "${CONFIRM_RESTORE:-}" != "YES" ]; then
  echo "Rechazado: define CONFIRM_RESTORE=YES para restaurar (operación destructiva en destino)." >&2
  exit 2
fi

MODE="${1:-}"
BACKUP="${2:-}"
TARGET="${3:-}"

case "$MODE" in
  sqlite)
    [ -f "$BACKUP" ] || { echo "No existe backup: $BACKUP" >&2; exit 1; }
    mkdir -p "$(dirname "$TARGET")"
    cp "$BACKUP" "$TARGET"
    echo "OK restore sqlite -> $TARGET"
    ;;
  postgres)
    [ -f "$BACKUP" ] || { echo "No existe backup: $BACKUP" >&2; exit 1; }
    [ -n "$TARGET" ] || { echo "Falta URL postgres destino" >&2; exit 1; }
    pg_restore --clean --if-exists --no-owner --dbname="$TARGET" "$BACKUP"
    echo "OK restore postgres -> $TARGET"
    ;;
  *)
    echo "Uso: CONFIRM_RESTORE=YES $0 {sqlite|postgres} <backup_file> <target>" >&2
    exit 1
    ;;
esac
