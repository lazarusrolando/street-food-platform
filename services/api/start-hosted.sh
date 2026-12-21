#!/bin/sh
set -eu
: "${JWT_SECRET:?Set the JWT signing secret in the hosting dashboard}"
: "${REDIS_URL:?Set the private Redis URL in the hosting dashboard}"
export APP_ENV=production
# Do not silently start a new database in the disposable container filesystem.
if ! awk '$5 == "/data" { found=1 } END { exit !found }' /proc/self/mountinfo || [ ! -w /data ]; then
  echo 'Attach a writable persistent volume at /data (UID 10001).' >&2
  exit 1
fi
export DATABASE_URL="sqlite:////data/streetfood.db"
exec_after_migrate() {
  python -m app.migrate
  exec python -m uvicorn app.main:app --host 0.0.0.0 --port 8080 --workers 1
}
exec_after_migrate
