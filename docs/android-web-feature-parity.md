# Android and web feature parity

Compare the customer website (`apps/web`) with Android (`apps/mobile`). The separate web moderation console (`apps/admin`) is noted separately. Customers must never gain access to shop management or moderation as a result of parity work.

| Workflow | Status |
| --- | --- |
| Customer profile and display name | Available on web and Android. |
| Notification inbox, read status, and preferences | Available on both, using the shared account API. Device push is separate and not enabled for web by this work. |
| Save/unsave a vendor and browse saved places | Available on both, using the shared favorites API. |
| Browse and submit vendor reviews | Available on both, using the same food, hygiene and value ratings. |
| Vendor dashboard and shop settings | Admin-only. Shop creation, menu, schedule, orders, availability, delivery settings and live shop location are present on both. |
| Shop address Google Places search | Web and Android use the same admin-only search. Selecting a result does not publish the address; the pin and sharing action still require confirmation. |
| Driver workflow | Customer live tracking and driver GPS controls are available on both. Web GPS requires localhost or HTTPS, stops when the tab is hidden, and requires explicit start/resume. |
| Account deletion and theme choice | Both expose system/light/dark theme choice and account deletion with password confirmation. |
| Moderation | The separate web console and Android Profile moderation tools use the same APIs. Moderators can review reports and verify vendors. Vendor suspension and account administration are admin-only. |

Android unit tests cannot verify Google Maps tiles or a workflow on a physical phone. Device-only items such as Android notification permissions and the Android API connection setting are not browser features.