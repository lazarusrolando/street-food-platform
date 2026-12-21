# Namma Saapadu on Render

The archived paid Blueprint in `docs/render.paid.yaml` runs FastAPI in Singapore with a 1 GB
persistent disk and a private Redis-compatible Key Value service for the
production login rate limiter. It runs migrations before starting Uvicorn and
uses `/ready` as its health check. SQLite is single-instance; the paid plan does
not sleep when idle, but deployments with an attached disk can briefly interrupt
traffic.

## Deploy

1. Review and publish **only** the intended backend files and Blueprint to the
   connected Git branch. This local checkout has uncommitted API changes. Do not
   commit database files, backups, local environment files, logs, or credentials.
   Check already-tracked files for secrets before pushing any updates.
2. In Render, create a Blueprint for the approved Git branch and explicitly select `docs/render.paid.yaml`. Review recurring
   charges before applying it. Enter `CORS_ORIGINS` as a comma-separated list of
   exact origins, without trailing slashes. For local web testing use
   `http://localhost:5173,http://localhost:5174`; add deployed HTTPS web origins
   when available. The Blueprint generates the production signing key. Existing
   users must sign in again after moving to the new API.
3. Verify `https://<service>.onrender.com/ready` returns `{"status":"ready"}`.
   The initial cloud database is empty; don't move web or Android clients over yet
   if you want to keep local records.

## Move existing data (only after approval)

1. Confirm the local database in use. Pause local writes for the final cutover
   and take a fresh snapshot. From `services/api` on Windows:

   ```powershell
   .\.venv\Scripts\python.exe -m app.backup_sqlite ..\..\streetfood.db "$env:USERPROFILE\namma-saapadu-cutover.db"
   ```

   This uses SQLite's backup API, which includes committed WAL transactions.
   Keep the original and backup private. Never put the snapshot in GitHub or a
   public URL.
2. Use Render Shell/authorized SSH to transfer the snapshot to a **new** private
   file on the persistent disk (e.g. `/var/data/streetfood-import.db`). Verify
   SHA-256 matches the local snapshot and run SQLite integrity checks before
   switching. Do not replace a file the server already has open. Create a
   timestamped filename if an import file already exists.
3. Set the service's `DATABASE_URL` to the verified new filename (e.g.
   `sqlite:////var/data/streetfood-import.db`) and redeploy. Update that Blueprint
   value before subsequent syncs, so a sync cannot switch back to the empty
   database. Check readiness and verify expected vendor/order data and sign-in
   with an authorized account before switching clients. Stop local writes after
   cutover to avoid diverging databases. Retain encrypted off-service backups.
4. For web and admin, set `VITE_API_URL` to
   `https://<service>.onrender.com/api/v1` and rebuild/redeploy the frontends.
   For Android Connection settings enter the HTTPS **base** address without
   `/api/v1`. For a future Android bundle default, set
   `EXPO_PUBLIC_API_URL=https://<service>.onrender.com/api/v1`.

This Blueprint does not deploy the web UI, Android app, or background worker.
In-app notifications remain in SQLite; push delivery needs a separate worker.
