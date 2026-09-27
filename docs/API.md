# API reference

Base URL: `/api/v1`. Interactive OpenAPI docs are at `/docs`; JSON schema at `/openapi.json`. Requests and responses use JSON except empty `204` responses. Protected routes require `Authorization: Bearer <access_token>`.

## Authentication and profile

| Method | Endpoint | Auth | Description |
|---|---|---|---|
| POST | `/auth/register` | No | Create email/password customer account |
| POST | `/auth/login` | No | Login and issue access + refresh token |
| POST | `/auth/refresh` | No | Rotate refresh token |
| POST | `/auth/logout` | No | Revoke refresh token |
| GET | `/auth/me` | Yes | Current account profile |
| PATCH | `/auth/me` | Yes | Update display name or preferred language (`en`, `ta`, `hi`, `te`, `ml`, `kn`, `bn`, `mr`, `gu`) |
| DELETE | `/auth/me` | Yes | Confirm password, revoke sessions, anonymize account, remove reviews/favorites and deactivate sole-managed vendors |

## Vendors, location, and schedule

| Method | Endpoint | Auth | Description |
|---|---|---|---|
| POST | `/vendors` | Yes | Create a vendor owned by the caller |
| GET | `/vendors/mine` | Yes | Managed vendor profiles |
| GET | `/vendors/{id}` | No | Public vendor profile |
| PATCH | `/vendors/{id}` | Owner/manager/admin | Update profile |
| GET | `/vendors/nearby` | No | Radius search; `latitude`, `longitude`, `radius_meters` (100–10,000), `limit` (1–100) |
| GET | `/vendors/{id}/location` | No | Most useful location with `live`, `fixed`, or `stale` freshness |
| POST | `/vendors/{id}/location/live` | Owner/manager/admin | Explicitly share current point; expires by configured freshness policy |
| PUT | `/vendors/{id}/location/fixed` | Owner/manager/admin | Set/replace fixed point |
| DELETE | `/vendors/{id}/location/live` | Owner/manager/admin | Stop sharing live point and delete it |
| PATCH | `/vendors/{id}/status` | Owner/manager/admin | Explicitly set open, closed, temporarily closed, or sold out |
| GET | `/vendors/{id}/schedule` | No | Weekly scheduled stops, in Asia/Kolkata |
| PUT | `/vendors/{id}/schedule` | Owner/manager/admin | Replace the weekly schedule; each entry carries its scheduled coordinates |

Nearby currently includes fresh live points and fixed points. A schedule is informational and is not used to infer that a vendor is open or to generate current map pins. Availability stays vendor controlled.

## Menus, search, reviews, and favorites

| Method | Endpoint | Auth | Description |
|---|---|---|---|
| GET | `/vendors/{id}/menu` | No | Items ordered by menu category |
| POST | `/vendors/{id}/menu/categories` | Owner/manager/admin | Create menu category |
| POST | `/vendors/{id}/menu/items` | Owner/manager/admin | Add item and numeric INR price |
| PATCH | `/vendors/{id}/menu/items/{item_id}` | Owner/manager/admin | Update item fields and availability |
| DELETE | `/vendors/{id}/menu/items/{item_id}` | Owner/manager/admin | Remove item |
| GET | `/search?q=...` | No | Trigram/substring vendor and available-food search; optionally `latitude` + `longitude`, `max_price`, vendor type, and explicit availability filters |
| GET | `/vendors/{id}/reviews` | No | Visible reviews, `limit` (1–100), `offset` |
| GET | `/vendors/{id}/ratings` | No | Food, community hygiene, value aggregates and review count |
| POST | `/vendors/{id}/reviews` | Yes | One review per user/vendor; food, hygiene and value each 1–5 |
| POST | `/reviews/{review_id}/helpful` | Yes | Idempotent helpful vote |
| GET | `/favorites` | Yes | Current user's saved vendor list |
| PUT | `/favorites/{vendor_id}` | Yes | Save vendor (idempotent) |
| DELETE | `/favorites/{vendor_id}` | Yes | Remove saved vendor |
| POST | `/reports` | Yes | Report vendor, review, menu item, or location |

Search uses case-insensitive substring matching. Transliteration and advanced language-aware ranking are not implemented yet. Radius search filters with a bounding box in SQL and computes great-circle distance in Python.

## Customer and restaurant orders

Orders are authenticated. Customers can place pickup orders paid at the vendor, or delivery orders paid cash on delivery when the vendor has enabled delivery. Delivery requires a street address and coordinates, and the API checks the customer is within the vendor's configured radius of its current or fixed location. Delivery is arranged by the vendor; the platform does not yet assign couriers. The API recalculates totals and delivery fees from vendor settings; client-submitted totals are never accepted. A vendor must explicitly be `open` and the selected items must still be available.

| Method | Endpoint | Auth | Description |
|---|---|---|---|
| POST | `/orders` | Customer | Place a pickup order for one vendor |
| GET | `/orders/mine?limit=30` | Customer | List the caller's most recent orders |
| GET | `/orders/vendors/{vendor_id}?limit=50` | Vendor owner/manager/admin | List orders for the vendor dashboard |
| PATCH | `/orders/{order_id}/status` | Vendor owner/manager/admin | Advance or reject an order |
| POST | `/orders/{order_id}/cancel` | Order customer | Cancel while the order is still `placed` |
| PATCH | `/vendors/{vendor_id}/ordering-settings` | Vendor owner/manager/admin | Enable delivery and set fee and radius |

Create request:

```json
{
  "vendor_id": "uuid",
  "fulfillment_type": "pickup",
  "payment_method": "pay_at_vendor",
  "customer_note": "Less spicy, please",
  "items": [{ "menu_item_id": "uuid", "quantity": 2 }]
}
```

For delivery, set `fulfillment_type` to `delivery`, `payment_method` to `cash_on_delivery`, and include `delivery_address`, `delivery_latitude`, and `delivery_longitude`. Vendor settings use `{ "delivery_enabled": true, "delivery_fee": 20, "delivery_radius_m": 3000 }`.

Restaurant order status advances `placed → accepted → preparing → ready → completed`. The vendor can reject a `placed` order; the customer can cancel it before the vendor accepts it. Menu names and prices are snapshotted into order items. Status updates can be polled from `/orders/mine` and the Android vendor dashboard refreshes incoming orders every 20 seconds.

## Administration

Moderator or admin:

- `GET /admin/reports?status=open&limit=50&offset=0`
- `PATCH /admin/reports/{id}` with `{ "status": "under_review|resolved|rejected" }`
- `GET /admin/vendors?q=...&limit=50&offset=0`
- `PATCH /admin/vendors/{id}/verification` with trust level and optional note
- `PATCH /admin/reviews/{id}` with visible, pending, or hidden status

Admin only:

- `GET /admin/users?q=...&limit=50&offset=0`
- `PATCH /admin/users/{id}/active` with `{ "is_active": true|false }` (self-disable is blocked)
- `PATCH /admin/vendors/{id}/active?is_active=false`

## Notifications

- `PUT /notifications/device` with an Expo token and Android/iOS platform; replaces an existing token owner safely.
- `DELETE /notifications/device?token=...` unregisters the caller's device.
- `GET /notifications?limit=30&offset=0` returns the caller's inbox.
- `PATCH /notifications/{id}/read` marks only the caller's notification as read.
- `GET /notifications/preferences` and `PATCH /notifications/preferences` manage vendor updates, saved vendor updates, promotions, and service notices.

When a vendor transitions into `open`, the API creates SQL inbox/outbox entries for users who saved the vendor and have both related preferences enabled. The host-run worker delivers Expo push messages. SQLite is the durable outbox; Redis is a queue hint, and pending SQL rows are retried by worker polling. Push provider acceptance is not a delivery receipt.

Vendor permissions are verified from `vendor_users` for every write. Platform roles are loaded from the database for every authenticated request.

## Errors and operational endpoints

FastAPI validation errors use HTTP 422. Application errors include a stable `detail.code` and safe message. Common codes include `INVALID_CREDENTIALS`, `FORBIDDEN`, `VENDOR_NOT_FOUND`, `LOCATION_NOT_FOUND`, `RATE_LIMITED`, and `REVIEW_EXISTS`.

- `GET /health`: process liveness only.
- `GET /ready`: SQLite + Redis dependency check.

The API uses offset pagination for report/review/admin lists and bounded result limits. A cursor API should be introduced before large-scale feed traffic. There is no blanket response envelope yet; endpoint response models are explicit and OpenAPI documented.
