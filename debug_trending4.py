import sqlite3
from datetime import datetime, timedelta

conn = sqlite3.connect('C:/Users/lazar/street-food-platform/streetfood.db')
conn.row_factory = sqlite3.Row

now = datetime.utcnow()
window_30m = (now - timedelta(minutes=30)).isoformat()
window_2h = (now - timedelta(hours=2)).isoformat()

print(f"Now (UTC): {now.isoformat()}")
print(f"30m window: {window_30m}")
print(f"2h window: {window_2h}")

# Test query WITHOUT vendor_locations join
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
        SUM(oi.quantity) AS total_qty_2h,
        SUM(CASE WHEN o.created_at >= ? THEN oi.quantity ELSE 0 END) AS total_qty_30m
    FROM order_items oi
    JOIN orders o ON o.id = oi.order_id
    JOIN vendors v ON v.id = o.vendor_id AND v.is_active = TRUE
    JOIN menu_items mi ON mi.id = oi.menu_item_id AND mi.is_available = TRUE
    WHERE o.created_at >= ?
      AND o.status IN ('accepted', 'preparing', 'ready', 'completed')
    GROUP BY v.id, mi.id, v.name, v.vendor_type, mi.name, mi.price, mi.currency,
             mi.is_vegetarian, mi.spice_level, mi.prep_time_minutes
    HAVING total_qty_2h > 0
    """,
    (window_30m, window_2h),
).fetchall()

print(f"\nFound {len(rows)} rows (no location join):")
for row in rows:
    print(dict(row))