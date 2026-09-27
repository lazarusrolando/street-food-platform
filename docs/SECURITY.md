# Authentication security

- Passwords are hashed with Argon2id through `argon2-cffi`; plaintext passwords are never persisted.
- Access tokens are HS256 JWTs with issuer, audience, token-use, subject, issued-at, expiry, and unique token ID claims. Default lifetime is 15 minutes.
- Refresh credentials are random opaque values. The database stores only SHA-256 hashes, with a 30-day default expiry. Refresh rotates the credential and records its replacement. Reuse of a revoked credential revokes active credentials in the same family.
- Logout revokes the supplied refresh credential. Access tokens expire naturally; account deactivation blocks current-user requests immediately.
- Login, registration, and refresh use Redis fixed-window IP rate limits. Authentication fails closed with `503` if Redis is unavailable.
- Nearby search, vendor creation, location updates, review creation, helpful votes, reports, and search have bounded Redis rate limits.
- Registration cannot set platform roles. Only server-side administrative workflows may grant moderator/admin roles.
- Every vendor mutation checks `vendor_users` membership or an active platform admin. Moderator and admin console routes enforce platform roles on the API.
- Vendor live points are only written after an explicit vendor action, expire by freshness policy, replace earlier points, and are deleted when the vendor stops sharing. The app requests foreground location only; no background tracking is configured.
- Review hygiene scores are identified as community feedback and never presented as official inspection results. Paid promotion does not change trust levels.
- Push device tokens are scoped to the signed-in user and can be removed by that user. Push messages contain vendor identifiers and short vendor status copy, not account secrets or location history.
- `JWT_SECRET` must be unique, secret, and at least 32 characters. Keep it in `.env` locally or a managed secret store in deployment. Use HTTPS in all shared environments.

Email/password authentication and account deletion are implemented. Phone OTP is intentionally unavailable until an SMS delivery provider is configured; do not send production OTPs through logs or responses. Password recovery, email verification, and signed object-storage upload need provider-backed implementation before public production launch. Push token delivery uses the Expo outbox worker; use a restricted EAS project and protect any Expo access token. Use TLS, restricted Android map credentials, database backups, and managed secrets in deployed environments.
