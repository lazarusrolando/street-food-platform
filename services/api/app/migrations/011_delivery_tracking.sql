CREATE TABLE delivery_tracking (
    order_id TEXT PRIMARY KEY REFERENCES orders(id) ON DELETE CASCADE,
    driver_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    sharing_id TEXT,
    latitude REAL CHECK (latitude BETWEEN -90 AND 90),
    longitude REAL CHECK (longitude BETWEEN -180 AND 180),
    updated_at TEXT
);
CREATE TRIGGER clear_delivery_tracking
AFTER UPDATE OF status ON orders
WHEN NEW.status IN ('completed', 'cancelled', 'rejected')
BEGIN
    DELETE FROM delivery_tracking WHERE order_id = NEW.id;
END;
