# SQLite schema and migrations

SQLite 3 (bundled with Python 3.11+) is the data store. Application repositories use direct parameterized `sqlite3` SQL through a shared connection factory in `app/core/database.py`. There is no ORM. Migrations are ordered `.sql` files in `services/api/app/migrations/`.

## Database location and settings

`DATABASE_URL` (default `sqlite:///streetfood.db`) names the database file; relative paths resolve against the repository root so the API and the worker share the same file. Every connection enables `PRAGMA foreign_keys = ON` and `PRAGMA journal_mode = WAL`, so readers and the notification worker do not block the API's writes. Timestamps are stored as UTC `TEXT` in `YYYY-MM-DD HH:MM:SS` form.

## Core tables

- `users`: login identity, preferred language, account state, and server-controlled platform role.
- `vendors`, `vendor_users`: public vendor profile and owner/manager membership.
- `vendor_locations`: fixed, scheduled, and vendor-shared live latitude/longitude points with accuracy, timestamp, optional expiry.
- `vendor_schedules`, `vendor_status`: weekly expected stops and explicit current availability, stored separately.
- `menu_categories`, `menu_items`: menu organization, numeric prices in INR, item availability, vegetarian flag, and spice level.
- `reviews`, `review_images`, `review_helpful_votes`, `favorites`: community feedback and saved vendors. Current review API accepts one review per user/vendor.
- `reports`, `verification_records`, `moderation_audit`: moderation queue, vendor trust review history, and admin/moderator action record.
- `notification_preferences`, `device_tokens`, `notifications`: opt-in categories, Expo device registrations, inbox and durable push outbox state.
- `refresh_tokens`: only hashes of opaque refresh credentials, rotation family and revocation state.
- `orders`, `order_items`: customer orders, vendor-scoped status, item name/price snapshots, pickup or delivery details, cash payment method, and configured delivery fee.

Delivery addresses and coordinates are private order data returned only to the order customer and that vendor's owner/manager (or an admin). A delivery is accepted only when the vendor has enabled delivery and the customer coordinates fall within the configured radius of a fresh live or fixed vendor location. Vendors arrange delivery themselves; the platform does not assign couriers or collect payment online.

## Geospatial and search behavior

Vendor points are plain `REAL` latitude/longitude columns; SQLite has no spatial extension. Bounding-box filtering narrows candidate rows in SQL, and great-circle distance (haversine) is computed in Python in `app/repositories/locations.py`. Nearby search returns vendors whose freshest point falls inside the requested radius; partial unique indexes allow at most one fixed and one live point per vendor. Upserting live points replaces the stored coordinate; stopping live sharing deletes it, so there is no movement history.

Search uses case-insensitive `LIKE` substring matching on vendor and menu names — SQLite has no trigram extension. Ranking (exact-substring-first, then distance) also happens in Python after a bounded SQL fetch. There is no external search cluster.

## Migration process

Run `python -m app.migrate` from `services/api` after setting `JWT_SECRET` (at least 32 characters); `DATABASE_URL` defaults to the repository-root `streetfood.db`. The migration runner creates `schema_migrations` itself, runs each new SQL file in a transaction, and records its filename. Migrations are forward-only. SQLite cannot roll back DDL inside a failed migration transaction, so a failed migration can leave partial schema; back up the database file (or copy it) before applying migrations in any environment with real data. Back up data before production migrations; schema rollback is not automated.

`python -m app.seed_dev` (from `services/api`) loads `scripts/seed_dev.sql`, which creates clearly marked sample Chennai vendors/menus for development. It contains no real businesses or credentials.

## Concurrency notes

The API opens a fresh connection per request, and the worker opens a connection per notification. WAL mode allows one writer at a time; the 30-second busy timeout keeps brief write contention from surfacing as errors. `SELECT ... FOR UPDATE`/`FOR SHARE` hints are ignored (SQLite locks the whole database during writes); the auth and order status transitions still run inside transactions.
