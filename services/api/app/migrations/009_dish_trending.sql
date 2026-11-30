-- Hot Now: Trending dishes snapshot table
-- Populated by a background worker every 5 minutes from recent orders

CREATE TABLE dish_trending_snapshots (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    vendor_id TEXT NOT NULL REFERENCES vendors(id) ON DELETE CASCADE,
    menu_item_id TEXT NOT NULL REFERENCES menu_items(id) ON DELETE CASCADE,
    vendor_name TEXT NOT NULL,
    vendor_type TEXT NOT NULL,
    item_name TEXT NOT NULL,
    item_price NUMERIC(10,2) NOT NULL,
    item_currency TEXT NOT NULL DEFAULT 'INR',
    item_is_vegetarian BOOLEAN,
    item_spice_level INTEGER,
    item_prep_time_minutes INTEGER,
    order_count_30m INTEGER NOT NULL DEFAULT 0,
    order_count_2h INTEGER NOT NULL DEFAULT 0,
    snapshot_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    latitude REAL,
    longitude REAL,
    location_type TEXT CHECK (location_type IN ('fixed', 'live')),
    location_label TEXT
);

CREATE INDEX idx_trending_snapshot_time ON dish_trending_snapshots(snapshot_at DESC);
CREATE INDEX idx_trending_vendor_item ON dish_trending_snapshots(vendor_id, menu_item_id);
CREATE INDEX idx_trending_location ON dish_trending_snapshots(latitude, longitude) WHERE latitude IS NOT NULL AND longitude IS NOT NULL;

-- View for the latest snapshot per vendor+item (for API queries)
CREATE VIEW latest_dish_trending AS
SELECT
    dts.vendor_id,
    dts.menu_item_id,
    dts.vendor_name,
    dts.vendor_type,
    dts.item_name,
    dts.item_price,
    dts.item_currency,
    dts.item_is_vegetarian,
    dts.item_spice_level,
    dts.item_prep_time_minutes,
    dts.order_count_30m,
    dts.order_count_2h,
    dts.latitude,
    dts.longitude,
    dts.location_type,
    dts.location_label,
    dts.snapshot_at
FROM dish_trending_snapshots dts
JOIN (
    SELECT vendor_id, menu_item_id, MAX(snapshot_at) AS max_snapshot
    FROM dish_trending_snapshots
    GROUP BY vendor_id, menu_item_id
) latest ON dts.vendor_id = latest.vendor_id
    AND dts.menu_item_id = latest.menu_item_id
    AND dts.snapshot_at = latest.max_snapshot;