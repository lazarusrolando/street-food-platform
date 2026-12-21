# Northflank Free deployment

Use a Developer Sandbox project on Northflank Cloud, not Pay as you go. Confirm
that the UI allows one persistent service volume and one private Redis addon
within the free allowance before provisioning. Do not substitute ephemeral
storage for an existing production database. Card verification is done by
the account owner; do not send card details, authentication codes or API
tokens in chat.

- Build context: `/services/api`; Dockerfile: `/services/api/Dockerfile`.
  Build from a reviewed backend-only branch, not a bulk commit of local work.
  The build context deliberately excludes local databases, credentials and logs.
- Run exactly one API instance with a single Uvicorn worker. Mount a persistent
  volume to `/data`, writable by UID/GID 10001. The container refuses to boot
  without that mount, without the signing key, or without a Redis URL.
- Set `JWT_SECRET` to a strong random secret in Northflank, set `REDIS_URL`
  to the private Redis endpoint, and set `CORS_ORIGINS` to the exact authorized
  browser origins. Do not expose Redis publicly. Add one public HTTP port,
  8080, through Northflank HTTPS; use `/ready` for readiness.
- Verify startup and persistence using disposable data first. For the final
  import, pause local writes, use `app.backup_sqlite` to take and verify the
  snapshot, then transfer it over an authorized private channel. Do not
  overwrite a live SQLite file. Test sign-in and expected records and confirm
  persistence before switching the clients. Never commit a database to Git.
- Once live, set a UptimeRobot Free HTTP monitor for
  `https://<api-host>/ready`, at the default 5-minute interval. Use a private
  alert contact and verify a green check; do not create a public status page
  or expose application data. If the monitor account isn't signed in, the
  owner must complete sign-in.
- No client settings change until readiness and imported data are verified.
  Android takes the HTTPS base address; web uses that address plus `/api/v1`.
