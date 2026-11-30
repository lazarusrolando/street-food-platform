"""
Background job to compute trending dishes from recent orders.
Run every 5 minutes via cron or scheduler.
"""
import os
import sqlite3
import uuid
from datetime import datetime, timedelta
from pathlib import Path


def database_file_path() -> str:
    """Get the database file path, matching the API connection factory."""
    raw_path = os.getenv("DATABASE_URL", "sqlite:///streetfood.db").removeprefix("sqlite:///")
    if raw_path == ":memory:":
        raise SystemExit("Cannot run trending job against in-memory database")
    path = Path(raw_path)
    if not path.is_absolute():
        # Match the API connection factory: relative paths resolve against the repository root.
        # From app/core/trending.py -> parents[4] = street-food-platform (repo root)
        path = Path(__file__).resolve().parents[4] / path
    if not path.is_file():
        raise SystemExit(f"Database not found: {path}. Run migrations first.")
    return str(path)


def compute_trending_snapshot(conn: sqlite3.Connection) -> int:
    """
    Compute trending dishes from orders in the last 2 hours.
    Inserts a new snapshot row for each vendor+menu_item combination.
    Returns the number of rows inserted.
    """
    now = datetime.utcnow()
    window_30m = (now - timedelta(minutes=30)).isoformat()
    window_2h = (now - timedelta(hours=2)).isoformat()
    snapshot_at = now.isoformat()

    # Get order items from the last 2 hours, joined with menu items and vendor locations
    # Use datetime() to normalize timestamps for correct comparison (handles both ' ' and 'T' separators)
    rows = conn.execute(
        """
        SELECT
            v.id AS vendor_id,
            mi.id AS menu_item_id,
            v.name AS vendor_name,
            v.vendor_type,
            mi.name AS item_name,
            mi.price AS item_price,
            mi.currency AS item_currency,
            mi.is_vegetarian AS item_is_vegetarian,
            mi.spice_level AS item_spice_level,
            mi.prep_time_minutes AS item_prep_time_minutes,
            vl.latitude,
            vl.longitude,
            vl.location_type,
            vl.label AS location_label,
            SUM(oi.quantity) AS total_qty_2h,
            SUM(CASE WHEN datetime(o.created_at) >= datetime(?) THEN oi.quantity ELSE 0 END) AS total_qty_30m
        FROM order_items oi
        JOIN orders o ON o.id = oi.order_id
        JOIN vendors v ON v.id = o.vendor_id AND v.is_active = TRUE
        JOIN menu_items mi ON mi.id = oi.menu_item_id AND mi.is_available = TRUE
        LEFT JOIN vendor_locations vl ON vl.id = (
            SELECT l.id FROM vendor_locations l
            WHERE l.vendor_id = v.id AND l.is_active = TRUE
              AND (l.location_type = 'fixed' OR (l.location_type = 'live'
                  AND datetime(l.expires_at) > CURRENT_TIMESTAMP
                  AND datetime(l.recorded_at) >= datetime('now', '-30 minutes')))
            ORDER BY CASE WHEN l.location_type = 'live' THEN 0 ELSE 1 END, l.recorded_at DESC LIMIT 1)
        WHERE datetime(o.created_at) >= datetime(?)
          AND o.status IN ('accepted', 'preparing', 'ready', 'completed')
        GROUP BY v.id, mi.id, v.name, v.vendor_type, mi.name, mi.price, mi.currency,
                 mi.is_vegetarian, mi.spice_level, mi.prep_time_minutes,
                 vl.latitude, vl.longitude, vl.location_type, vl.label
        HAVING total_qty_2h > 0
        """,
        (window_30m, window_2h),
    ).fetchall()

    if not rows:
        return 0

    insert_count = 0
    for row in rows:
        (
            vendor_id, menu_item_id, vendor_name, vendor_type, item_name,
            item_price, item_currency, item_is_vegetarian, item_spice_level,
            item_prep_time_minutes, latitude, longitude, location_type,
            location_label, total_qty_2h, total_qty_30m
        ) = row

        conn.execute(
            """
            INSERT INTO dish_trending_snapshots (
                vendor_id, menu_item_id, vendor_name, vendor_type, item_name,
                item_price, item_currency, item_is_vegetarian, item_spice_level,
                item_prep_time_minutes, order_count_30m, order_count_2h,
                snapshot_at, latitude, longitude, location_type, location_label
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                vendor_id, menu_item_id, vendor_name, vendor_type, item_name,
                item_price, item_currency, item_is_vegetarian, item_spice_level,
                item_prep_time_minutes, total_qty_30m, total_qty_2h,
                snapshot_at, latitude, longitude, location_type, location_label
            ),
        )
        insert_count += 1

    # Clean up old snapshots (keep last 24 hours = ~288 snapshots at 5-min intervals)
    conn.execute(
        "DELETE FROM dish_trending_snapshots WHERE snapshot_at < datetime('now', '-24 hours')"
    )

    conn.commit()
    return insert_count


def run_trending_job() -> None:
    """Main entry point for the trending computation job."""
    db_path = database_file_path()
    conn = sqlite3.connect(db_path, timeout=30)
    conn.row_factory = sqlite3.Row
    try:
        count = compute_trending_snapshot(conn)
        print(f"[{datetime.utcnow().isoformat()}] Trending snapshot computed: {count} dishes")
    except Exception as exc:
        conn.rollback()
        raise
    finally:
        conn.close()


if __name__ == "__main__":
    run_trending_job()