import uuid
from decimal import Decimal

from sqlite3 import Connection

from app.repositories.locations import _distance_meters

CENT = Decimal("0.01")


def _money(value: object) -> Decimal:
    return Decimal(str(value)).quantize(CENT)


def get_orderable_items(connection: Connection, vendor_id: uuid.UUID, item_ids: list[uuid.UUID]) -> list[dict]:
    if not item_ids:
        return []
    placeholders = ",".join("%s" for _ in item_ids)
    rows = connection.execute(
        f"""
        SELECT id, name, price, is_available
        FROM menu_items
        WHERE vendor_id = %s AND id IN ({placeholders})
        FOR SHARE
        """,
        (vendor_id, *item_ids),
    ).fetchall()
    # SQLite stores ids as TEXT; restore the psycopg-era contract so callers
    # can join these rows against request uuid.UUID values.
    return [{**row, "id": uuid.UUID(str(row["id"]))} for row in rows]


def get_delivery_quote(connection: Connection, vendor_id: uuid.UUID, latitude: float, longitude: float, stale_minutes: int) -> dict | None:
    vendor = connection.execute(
        f"""
        SELECT delivery_enabled, delivery_fee, delivery_radius_m
        FROM vendors v
        WHERE v.id = %s AND v.is_active = TRUE
        """,
        (vendor_id,),
    ).fetchone()
    if vendor is None:
        return None
    loc = connection.execute(
        """
        SELECT latitude, longitude FROM vendor_locations
        WHERE vendor_id = %s AND is_active = TRUE AND
          (location_type = 'fixed' OR (location_type = 'live'
           AND datetime(expires_at) > CURRENT_TIMESTAMP
           AND datetime(recorded_at) >= datetime('now', '-' || %s || ' minutes')))
        ORDER BY CASE WHEN location_type = 'live' THEN 0 ELSE 1 END, recorded_at DESC LIMIT 1
        """,
        (vendor_id, stale_minutes),
    ).fetchone()
    distance = (_distance_meters(latitude, longitude, loc["latitude"], loc["longitude"])
                if loc else None)
    return {**dict(vendor), "distance_meters": distance}


def update_delivery_settings(connection: Connection, vendor_id: uuid.UUID, fields: dict) -> dict | None:
    return connection.execute(
        """
        UPDATE vendors
        SET delivery_enabled = %s, delivery_fee = %s, delivery_radius_m = %s, updated_at = now()
        WHERE id = %s AND is_active = TRUE
        RETURNING id, delivery_enabled, delivery_fee, delivery_radius_m
        """,
        (fields["delivery_enabled"], fields["delivery_fee"], fields["delivery_radius_m"], vendor_id),
    ).fetchone()


def create_order(
    connection: Connection,
    order_id: uuid.UUID,
    customer_id: uuid.UUID,
    vendor_id: uuid.UUID,
    items: list[dict],
    customer_note: str | None,
    subtotal: Decimal,
    fulfillment_type: str,
    payment_method: str,
    delivery_fee: Decimal,
    delivery_address: str | None,
    delivery_latitude: float | None,
    delivery_longitude: float | None,
    *, offer_id: uuid.UUID | None = None, discount_paise: int = 0,
) -> None:
    # Use SQLite arithmetic for the legacy exact subtotal + fee CHECK;
    # quantize monetary snapshots at the API boundary.
    connection.execute(
        """
        INSERT INTO orders (
            id, vendor_id, customer_id, fulfillment_type, payment_method,
            subtotal, delivery_fee, total, delivery_address, delivery_latitude,
            delivery_longitude, customer_note, offer_id, discount_paise
        ) VALUES (%s, %s, %s, %s, %s, %s, %s, (%s + %s), %s, %s, %s, %s, %s, %s)
        """,
        (order_id, vendor_id, customer_id, fulfillment_type, payment_method, subtotal,
         delivery_fee, subtotal, delivery_fee, delivery_address, delivery_latitude,
         delivery_longitude, customer_note, offer_id, discount_paise),
    )
    # Multiply decimal menu prices before committing to SQLite numeric affinity.
    connection.executemany(
        """
        INSERT INTO order_items (id, order_id, menu_item_id, item_name, unit_price, quantity, line_total)
        VALUES (%s, %s, %s, %s, %s, %s, %s)
        """,
        [
            (uuid.uuid4(), order_id, item["id"], item["name"], _money(item["price"]), item["quantity"], _money(item["price"]) * item["quantity"])
            for item in items
        ],
    )


def _hydrate(connection: Connection, rows: list[dict]) -> list[dict]:
    if not rows:
        return []
    order_ids = [row["id"] for row in rows]
    items = connection.execute(
        f"""
        SELECT id, order_id, menu_item_id, item_name, unit_price, quantity, line_total
        FROM order_items WHERE order_id IN ({','.join('%s' for _ in order_ids)}) ORDER BY item_name, id
        """,
        tuple(order_ids),
    ).fetchall()
    by_order: dict[uuid.UUID, list[dict]] = {order_id: [] for order_id in order_ids}
    for item in items:
        by_order[item["order_id"]].append({**item, "unit_price": _money(item["unit_price"]), "line_total": _money(item["line_total"])})
    return [
        {**row, "subtotal": _money(row["subtotal"]), "delivery_fee": _money(row["delivery_fee"]),
         "discount": Decimal(row.get("discount_paise", 0)).scaleb(-2),
         "total": _money(row["total"]) - Decimal(row.get("discount_paise", 0)).scaleb(-2),
         "items": by_order[row["id"]]}
        for row in rows
    ]


def get_customer_orders(connection: Connection, customer_id: uuid.UUID, limit: int) -> list[dict]:
    rows = connection.execute(
        """
        SELECT o.*, v.name AS vendor_name, u.display_name AS customer_name
        FROM orders o JOIN vendors v ON v.id = o.vendor_id
        JOIN users u ON u.id = o.customer_id
        WHERE o.customer_id = %s AND o.customer_hidden = 0
        ORDER BY o.created_at DESC, o.id DESC LIMIT %s
        """,
        (customer_id, limit),
    ).fetchall()
    return _hydrate(connection, rows)


def remove_customer_order_from_history(connection: Connection, order_id: uuid.UUID, customer_id: uuid.UUID) -> bool:
    changed = connection.execute(
        """UPDATE orders SET customer_hidden = 1, customer_history_permanent = 1
           WHERE id = %s AND customer_id = %s AND status IN ('completed','rejected','cancelled')
           RETURNING id""", (order_id, customer_id),
    ).fetchone()
    if changed:
        return True
    if connection.execute("SELECT 1 FROM orders WHERE id = %s AND customer_id = %s", (order_id, customer_id)).fetchone():
        raise ValueError("Only finished orders can be removed.")
    return False


def get_vendor_orders(connection: Connection, vendor_id: uuid.UUID, limit: int) -> list[dict]:
    rows = connection.execute(
        """
        SELECT o.*, v.name AS vendor_name, u.display_name AS customer_name
        FROM orders o JOIN vendors v ON v.id = o.vendor_id
        JOIN users u ON u.id = o.customer_id
        WHERE o.vendor_id = %s
        ORDER BY o.created_at DESC, o.id DESC LIMIT %s
        """,
        (vendor_id, limit),
    ).fetchall()
    return _hydrate(connection, rows)


def get_order_for_customer(connection: Connection, order_id: uuid.UUID, customer_id: uuid.UUID) -> dict | None:
    row = connection.execute(
        """
        SELECT o.*, v.name AS vendor_name, u.display_name AS customer_name
        FROM orders o JOIN vendors v ON v.id = o.vendor_id
        JOIN users u ON u.id = o.customer_id
        WHERE o.id = %s AND o.customer_id = %s
        """,
        (order_id, customer_id),
    ).fetchone()
    return _hydrate(connection, [row])[0] if row else None


def update_vendor_order_status(
    connection: Connection, order_id: uuid.UUID, vendor_id: uuid.UUID, next_status: str
) -> dict | None:
    current = connection.execute(
        "SELECT status FROM orders WHERE id = %s AND vendor_id = %s FOR UPDATE",
        (order_id, vendor_id),
    ).fetchone()
    if current is None:
        return None
    allowed = {
        "placed": {"accepted", "rejected"},
        "accepted": {"preparing"},
        "preparing": {"ready"},
        "ready": {"completed"},
    }
    if next_status not in allowed.get(current["status"], set()):
        raise ValueError("This order cannot move to the requested status")
    updated = connection.execute(
        "UPDATE orders SET status = %s, updated_at = now() WHERE id = %s AND status = %s",
        (next_status, order_id, current["status"]),
    )
    if updated.rowcount != 1:
        raise ValueError("The order status changed. Refresh and try again.")
    row = connection.execute(
        """
        SELECT o.*, v.name AS vendor_name, u.display_name AS customer_name
        FROM orders o JOIN vendors v ON v.id = o.vendor_id
        JOIN users u ON u.id = o.customer_id WHERE o.id = %s
        """,
        (order_id,),
    ).fetchone()
    return _hydrate(connection, [row])[0]


def cancel_customer_order(connection: Connection, order_id: uuid.UUID, customer_id: uuid.UUID) -> dict | None:
    current = connection.execute(
        "SELECT status FROM orders WHERE id = %s AND customer_id = %s FOR UPDATE",
        (order_id, customer_id),
    ).fetchone()
    if current is None:
        return None
    if current["status"] != "placed":
        raise ValueError("Only a newly placed order can be cancelled")
    updated = connection.execute(
        "UPDATE orders SET status = 'cancelled', updated_at = now() WHERE id = %s AND status = 'placed'",
        (order_id,),
    )
    if updated.rowcount != 1:
        raise ValueError("The order status changed. Refresh and try again.")
    return get_order_for_customer(connection, order_id, customer_id)

