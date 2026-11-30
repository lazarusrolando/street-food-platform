# Architecture

## Runtime components

- **Android:** React Native + TypeScript on Expo SDK 57. React Navigation handles app flows, TanStack Query handles server state and offline cache, Zustand handles session/language state, and SecureStore contains auth tokens.
- **API:** FastAPI with direct `sqlite3` SQL repositories and ordered forward-only `.sql` migrations. Routes are split by auth, vendors, discovery, community, locations, and administration.
- **Database:** SQLite (WAL mode) with latitude/longitude storage; bounding-box SQL filtering plus Python haversine distance for nearby search, and case-insensitive substring matching for search.
- **Cache/rate limits:** Redis fixed-window request limits; development falls back to a process-local limiter when Redis is offline, while production requires Redis.
- **Admin:** React + TypeScript/Vite console. Authorization is enforced by the API, not the browser.
- **Worker:** standalone host process drains the SQLite notification outbox using Redis queue hints, sends Expo Push Service messages, and retries transient failures. Media and analytics jobs can be added when their provider contracts are selected.
- **Media:** no upload endpoint is enabled yet. Image metadata belongs in SQL, but image bytes need an S3-compatible or local provider before that workflow is released.

## Location model

Fixed location, scheduled stops, and explicitly shared live presence are different rows in `vendor_locations`. Live sharing is vendor initiated, replaces its previous point, and has an expiry/freshness window. Stopping sharing deletes the live point; no movement trail is kept. Nearby search includes fresh live and fixed points using bounding-box filtering in SQL and Python haversine distance ranking. Schedule coordinates are shown in the schedule API but do not imply current location or opening status.

## Trust and moderation

Food, hygiene, and value scores are separate community ratings. Hygiene scores are not official inspection results. Verification levels are unverified, community added, community verified, and platform verified. Verification and moderation actions are server-authorized and recorded in `moderation_audit` / `verification_records`; payment does not affect trust levels.

## Security boundaries

JWT access tokens are short-lived; opaque refresh tokens are rotated and stored as hashes. Passwords are Argon2id hashed. The authenticated user id and role come from the server token/database path, never a request body. Vendor writes require vendor membership or admin role; moderation routes require moderator/admin. Rate limiting uses Redis in production and a process-local fallback in development. Location sharing stays opt-in and no background vendor tracking is implemented.

## Current limits

Phone OTP, production object storage, external tile hosting, vendor analytics, natural-language AI search, locale transliteration, and full all-screen translation require provider or product decisions. Push requires an Expo project ID and Android development/release build. See README for host setup and API docs for exact paths.

