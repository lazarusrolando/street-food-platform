import sqlite3

conn = sqlite3.connect('C:/Users/lazar/street-food-platform/streetfood.db')
conn.row_factory = sqlite3.Row

# Test the vendor_locations subquery for one vendor
vendor_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa1'
rows = conn.execute(
    """
    SELECT l.id, l.vendor_id, l.latitude, l.longitude, l.location_type, l.label, l.is_active, l.recorded_at, l.expires_at,
           datetime(l.expires_at) > CURRENT_TIMESTAMP as expires_ok,
           datetime(l.recorded_at) >= datetime('now', '-30 minutes') as recent_ok
    FROM vendor_locations l
    WHERE l.vendor_id = ? AND l.is_active = TRUE
      AND (l.location_type = 'fixed' OR (l.location_type = 'live'
          AND datetime(l.expires_at) > CURRENT_TIMESTAMP
          AND datetime(l.recorded_at) >= datetime('now', '-30 minutes')))
    ORDER BY CASE WHEN l.location_type = 'live' THEN 0 ELSE 1 END, l.recorded_at DESC LIMIT 1
    """,
    (vendor_id,)
).fetchall()

print(f"Vendor locations for {vendor_id}:")
for row in rows:
    print(dict(row))

# Also check CURRENT_TIMESTAMP
ts = conn.execute("SELECT CURRENT_TIMESTAMP, datetime('now'), datetime('now', '-30 minutes')").fetchone()
print(f"\nCURRENT_TIMESTAMP: {ts[0]}")
print(f"datetime('now'): {ts[1]}")
print(f"datetime('now', '-30 minutes'): {ts[2]}")