#!/usr/bin/env bash
set -euo pipefail

# Backup seguro (no destructivo). Soporta SQLite (archivo) y PostgreSQL (pg_dump).
# Uso:
#   ./scripts/backup_db.sh sqlite /ruta/a/db.sqlite3 ./backups
#   ./scripts/backup_db.sh postgres "postgres://user:pass@host:5432/dbname" ./backups

MODE="${1:-}"
SOURCE="${2:-}"
OUTDIR="${3:-./backups}"
TS="$(date +%Y%m%d-%H%M%S)"
mkdir -p "$OUTDIR"

case "$MODE" in
  sqlite)
    [ -f "$SOURCE" ] || { echo "No existe archivo sqlite: $SOURCE" >&2; exit 1; }
    DEST="$OUTDIR/sqlite-backup-$TS.sqlite3"
    cp "$SOURCE" "$DEST"
    echo "OK backup sqlite: $DEST"
    ;;
  postgres)
    [ -n "$SOURCE" ] || { echo "Falta URL postgres" >&2; exit 1; }
    DEST="$OUTDIR/postgres-backup-$TS.dump"
    pg_dump --format=custom --file="$DEST" "$SOURCE"
    echo "OK backup postgres: $DEST"
    ;;
  *)
    echo "Uso: $0 {sqlite|postgres} <source> [outdir]" >&2
    exit 1
    ;;
esac
