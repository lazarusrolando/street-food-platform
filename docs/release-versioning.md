# Namma Saapadu release versions

Every completed feature update or bug fix should bump the customer website, moderation website, and Android app together, even when only one surface changed.

- Run `node scripts/bump-release.mjs` once for a normal update. Use `minor` or `major` only when deliberately releasing that type of change. Android's install build number always increments.
- Verify the app metadata and npm locks with `node scripts/bump-release.mjs --check`.
- Build the websites and rebuild the signed Android APK. Verify version name and build number in the resulting APK. Do not increment versions for read-only checks, restarts, or rebuilding the exact same release.
- Find the displayed version in the website footer, moderation header, and Android Profile tab. The Android build reads the version from the same Expo manifest as the Profile tab.
