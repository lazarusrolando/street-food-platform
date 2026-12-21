import json
import uuid

from sqlite3 import Connection


def register_device(connection: Connection, user_id: uuid.UUID, token: str, platform: str) -> dict:
    return connection.execute(
        """
        INSERT INTO device_tokens (id, user_id, token, platform, is_active, last_seen_at)
        VALUES (%s, %s, %s, %s, TRUE, now())
        ON CONFLICT (token) DO UPDATE SET user_id = EXCLUDED.user_id,
            platform = EXCLUDED.platform, is_active = TRUE, last_seen_at = now()
        RETURNING id, platform, last_seen_at
        """,
        (uuid.uuid4(), user_id, token, platform),
    ).fetchone()


def remove_device(connection: Connection, user_id: uuid.UUID, token: str) -> bool:
    return connection.execute(
        "DELETE FROM device_tokens WHERE user_id = %s AND token = %s RETURNING id",
        (user_id, token),
    ).fetchone() is not None


def list_notifications(connection: Connection, user_id: uuid.UUID, limit: int, offset: int) -> list[dict]:
    return connection.execute(
        """
        SELECT id, category, title, body, data, created_at, read_at
        FROM notifications n WHERE n.user_id = %s AND (n.fresh_batch_id IS NULL OR EXISTS (
            SELECT 1 FROM fresh_batches b JOIN menu_items m ON m.id=b.menu_item_id
            JOIN fresh_batch_follows f ON f.vendor_id=m.vendor_id AND f.user_id=n.user_id
            LEFT JOIN notification_preferences p ON p.user_id=n.user_id
            WHERE b.id=n.fresh_batch_id AND b.ended_at IS NULL AND b.expires_at > unixepoch()
              AND COALESCE(p.vendor_updates,TRUE)=TRUE
        ))
        ORDER BY created_at DESC, id DESC LIMIT %s OFFSET %s
        """,
        (user_id, limit, offset),
    ).fetchall()


def mark_read(connection: Connection, user_id: uuid.UUID, notification_id: uuid.UUID) -> bool:
    return connection.execute(
        "UPDATE notifications SET read_at = COALESCE(read_at, now()) WHERE id = %s AND user_id = %s RETURNING id",
        (notification_id, user_id),
    ).fetchone() is not None


def get_preferences(connection: Connection, user_id: uuid.UUID) -> dict:
    return connection.execute(
        """
        SELECT COALESCE(p.vendor_updates, TRUE) AS vendor_updates,
               COALESCE(p.favorites, TRUE) AS favorites,
               COALESCE(p.promotions, FALSE) AS promotions,
               COALESCE(p.system, TRUE) AS system
        FROM users u LEFT JOIN notification_preferences p ON p.user_id = u.id
        WHERE u.id = %s
        """,
        (user_id,),
    ).fetchone()


def update_preferences(connection: Connection, user_id: uuid.UUID, fields: dict) -> dict:
    allowed = {"vendor_updates", "favorites", "promotions", "system"}
    if not fields or not fields.keys() <= allowed:
        raise ValueError("Unsupported notification preference fields")
    connection.execute(
        "INSERT INTO notification_preferences (user_id) VALUES (%s) ON CONFLICT (user_id) DO NOTHING",
        (user_id,),
    )
    assignments = ", ".join(f"{field} = %s" for field in fields)
    connection.execute(
        f"UPDATE notification_preferences SET {assignments}, updated_at = now() WHERE user_id = %s",
        (*fields.values(), user_id),
    )
    return get_preferences(connection, user_id)


def add_favorite_open_notifications(connection: Connection, vendor_id: uuid.UUID) -> list[uuid.UUID]:
    favorites = connection.execute(
        """
        SELECT f.user_id, v.name
        FROM favorites f JOIN vendors v ON v.id = f.vendor_id
        LEFT JOIN notification_preferences p ON p.user_id = f.user_id
        WHERE f.vendor_id = %s AND v.is_active = TRUE
          AND COALESCE(p.vendor_updates, TRUE) = TRUE
          AND COALESCE(p.favorites, TRUE) = TRUE
        """,
        (vendor_id,),
    ).fetchall()
    ids = [uuid.uuid4() for _ in favorites]
    connection.executemany(
        """
        INSERT INTO notifications (id, user_id, category, title, body, data)
        VALUES (%s, %s, 'favorites', %s, 'A vendor you saved says it is open now.', %s)
        """,
        [(notification_id, row["user_id"], f"{row['name']} is open",
          json.dumps({"vendor_id": str(vendor_id)})) for notification_id, row in zip(ids, favorites)],
    )
    return ids

