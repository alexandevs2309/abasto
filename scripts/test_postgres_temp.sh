#!/usr/bin/env bash
set -euo pipefail

# Runs backend tests against an isolated temporary PostgreSQL cluster.
# No system PostgreSQL config/credentials are modified.
# Requires local PostgreSQL binaries (initdb/pg_ctl).

PG_BIN="${PG_BIN:-/usr/lib/postgresql/16/bin}"
PORT="${PG_PORT:-55432}"
TMPDIR="${TMPDIR:-/tmp/opencode/pgtest}"
DB_NAME="${DB_NAME:-abasto_test}"
DB_USER="${DB_USER:-postgres}"
KEEP_DATA="${KEEP_DATA:-0}"

rm -rf "$TMPDIR"
mkdir -p "$TMPDIR"
"$PG_BIN/initdb" -D "$TMPDIR/data" --auth=trust --username="$DB_USER" --no-locale -E UTF8 >/tmp/opencode/pg_init.log 2>&1
cat > "$TMPDIR/data/postgresql.auto.conf" <<CONF
listen_addresses = '127.0.0.1'
port = $PORT
unix_socket_directories = '$TMPDIR'
CONF
"$PG_BIN/pg_ctl" -D "$TMPDIR/data" -l "$TMPDIR/pg.log" -w start >/tmp/opencode/pg_start.log 2>&1
cleanup() {
  "$PG_BIN/pg_ctl" -D "$TMPDIR/data" -m fast stop >/tmp/opencode/pg_stop.log 2>&1 || true
  if [ "$KEEP_DATA" != "1" ]; then rm -rf "$TMPDIR"; fi
}
trap cleanup EXIT

"$PG_BIN/createdb" -h 127.0.0.1 -p "$PORT" -U "$DB_USER" "$DB_NAME" >/tmp/opencode/pg_createdb.log 2>&1

cd "$(dirname "$0")/../backend"
. .venv/bin/activate
export TEST_POSTGRES=1
export DJANGO_SETTINGS_MODULE=config.settings.test
export DB_ENGINE=django.db.backends.postgresql
export DB_NAME="$DB_NAME"
export DB_USER="$DB_USER"
export DB_PASSWORD=""
export DB_HOST=127.0.0.1
export DB_PORT="$PORT"

# Show summary clearly; avoid double -q suppressing summary.
if [ "$#" -eq 0 ]; then
  set -- -q
fi
python -m pytest "$@"
