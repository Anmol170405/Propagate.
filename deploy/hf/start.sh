#!/bin/bash
# Starts Postgres + Redis inside the container, migrates, then runs the API.
# Data is NOT persistent: it is lost whenever the Space restarts.
set -e
APP_DIR="${APP_DIR:-/app}"
PGBIN="$(ls -d /usr/lib/postgresql/*/bin | head -1)"
PGDATA="${PGDATA:-$HOME/pgdata}"
mkdir -p "$PGDATA"
if [ ! -s "$PGDATA/PG_VERSION" ]; then
  "$PGBIN/initdb" -D "$PGDATA" -U propagate --auth=trust >/dev/null
fi
if ! "$PGBIN/pg_ctl" -D "$PGDATA" status >/dev/null 2>&1; then
  rm -f "$PGDATA/postmaster.pid"
  "$PGBIN/pg_ctl" -D "$PGDATA" -o "-c listen_addresses=127.0.0.1 -c unix_socket_directories=/tmp" -l "$PGDATA/pg.log" -w start
fi
"$PGBIN/createdb" -h 127.0.0.1 -U propagate propagate 2>/dev/null || true
redis-cli ping >/dev/null 2>&1 || redis-server --daemonize yes --save "" --appendonly no >/dev/null
export DATABASE_URL="postgresql+psycopg://propagate@127.0.0.1:5432/propagate"
export REDIS_URL="redis://127.0.0.1:6379/0"
cd "$APP_DIR/backend"
python -m alembic upgrade head
exec python -m uvicorn app.main:app --host 0.0.0.0 --port "${PORT:-7860}"
