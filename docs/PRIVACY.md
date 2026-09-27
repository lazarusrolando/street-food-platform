# Privacy notice draft

**Status:** product draft for the platform operator to review and complete before public release. Add the operator's legal name, support contact, hosting/processor list, retention periods, and the final policy URL before publication.

## Information the service handles

- Account email, display name, preferred language, and password hash.
- Vendor profile, menu, schedule, and the fixed/live coordinates explicitly submitted by a vendor.
- Customer-submitted reviews, ratings, helpful votes, favorites, and reports.
- Basic request metadata used for security rate limits and operational logs.

The app requests foreground device location only when a customer asks to locate themselves or a vendor chooses “I'm Here” / records a scheduled stop. It does not continuously track vendors in the background. A live vendor point replaces its previous point and can be stopped by the vendor; no movement history is exposed.

## How information is used

Information supports account access, nearby search, public vendor discovery, moderation, reliability, and service security. Public vendor details, submitted menus, schedules, reviews, and explicitly shared location data can be seen by other users. Do not place private contact details or sensitive information in public descriptions or review comments.

Passwords are stored as Argon2id hashes. Refresh tokens are stored as hashes. The production operator must document actual hosting, database, map, notification, and object-storage providers here before launch.

## User choices

Users can change their display name and language, stop a vendor live-location share, manage device location permission in Android settings, sign out, and request account deletion from the profile. Account deletion revokes sessions, removes the user's reviews, favorites, reports, and vendor memberships, anonymizes account fields, and hides listings that have no other manager. Listings with another manager remain active.

## Contact and retention

**Privacy contact:** `[operator support email]` (replace before release).

The operator must set and publish retention/deletion periods for security logs, backups, media, and inactive records based on the actual deployment and applicable requirements. This repository does not configure production retention or third-party processors.
