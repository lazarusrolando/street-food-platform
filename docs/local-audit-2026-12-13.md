# Namma Saapadu local audit — 13 Dec 2026

## Fixes applied

- **Customer web:** Prevented duplicate checkout clicks, ignored outdated signed-in order responses after an account change, cleared checkout data on sign-out, and limited post-login redirects to the site. The delivery checkout keeps the dark palette and distinguishes a missing address from an out-of-range pin.
- **Web maps:** Customer discovery, shop profiles, and delivery tracking use Google Maps. The interactive renderer uses the existing browser key and can display multiple pins; a Google preview remains when the interactive map cannot start. Satellite tilt depends on Google support. A dashed delivery guide is not a driving route; the directions link opens the actual route in Google Maps.
- **Staff web:** Session refresh and switching accounts no longer apply results from the old session. Outdated staff searches no longer replace a newer result.
- **Android:** Localized Open Now filters send the same API status in every language. Fixed login validation, duplicate button submissions, invalid delivery coordinates, and account-specific Saved Places. Driver GPS stops on backgrounding/navigation. Connection buttons accommodate narrow screens and larger text.
- **API/SQLite:** Checkout reads availability, radius and prices inside the write transaction; cents remain accurate in subtotal, fee, and line totals. Corrected which location is eligible and allowed a current courier to take over when the previous claimant can no longer access the shop. No schema migration was required.
- **Local development:** Added scripts/check-local-services.ps1 for read-only checks and added ignore rules for local-only environment overrides and development logs. No Git push or billing changes.

## Verification

- 48 web/staff checks passed; both production builds passed.
- 20 Android checks and TypeScript check passed; signed debug APK rebuilt.
- 26 isolated API tests passed. The opt-in live Google Places call was excluded from this full API pass.
- Customer web, sign-in, the served customer module, admin web, API readiness, and Metro passed the local smoke checks. The API was reloaded on its existing localhost and home Wi-Fi listeners.
- No real orders, accounts, shop pins, or payments were changed. APK was not installed or launched on a physical phone.

## Phone checklist

Install apps/mobile/android/app/build/outputs/apk/debug/app-debug.apk over the existing signed debug app. On the same Wi-Fi, use the saved backend address if it still matches the PC. Verify sign-in, switch language and try Open Now, check shop map and picker, and review checkout without placing a real order unless intended.

Real GPS, Google tiles on the phone, and live delivery should be validated with a test order before relying on them. The UI duplicate-tap guard is not a guarantee against a retry after an ambiguous network timeout.