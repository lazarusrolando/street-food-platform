ALTER TABLE vendors ADD COLUMN delivery_enabled BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE vendors ADD COLUMN delivery_fee NUMERIC(8,2) NOT NULL DEFAULT 0 CHECK (delivery_fee >= 0);
ALTER TABLE vendors ADD COLUMN delivery_radius_m INTEGER NOT NULL DEFAULT 3000 CHECK (delivery_radius_m BETWEEN 250 AND 25000);

CREATE TABLE orders (
    id TEXT PRIMARY KEY,
    vendor_id TEXT NOT NULL REFERENCES vendors(id) ON DELETE RESTRICT,
    customer_id TEXT NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
    status VARCHAR(20) NOT NULL DEFAULT 'placed'
        CHECK (status IN ('placed','accepted','preparing','ready','completed','rejected','cancelled')),
    fulfillment_type VARCHAR(12) NOT NULL DEFAULT 'pickup' CHECK (fulfillment_type IN ('pickup','delivery')),
    payment_method VARCHAR(24) NOT NULL DEFAULT 'pay_at_vendor' CHECK (payment_method IN ('pay_at_vendor','cash_on_delivery')),
    subtotal NUMERIC(10,2) NOT NULL CHECK (subtotal >= 0),
    delivery_fee NUMERIC(8,2) NOT NULL DEFAULT 0 CHECK (delivery_fee >= 0),
    total NUMERIC(10,2) NOT NULL CHECK (total >= 0 AND total = subtotal + delivery_fee),
    delivery_address VARCHAR(500),
    delivery_latitude DOUBLE PRECISION,
    delivery_longitude DOUBLE PRECISION,
    customer_note VARCHAR(500),
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT ck_order_fulfillment_payment CHECK (
        (fulfillment_type = 'pickup' AND payment_method = 'pay_at_vendor' AND delivery_fee = 0 AND delivery_address IS NULL)
        OR
        (fulfillment_type = 'delivery' AND payment_method = 'cash_on_delivery' AND delivery_address IS NOT NULL
            AND delivery_latitude IS NOT NULL AND delivery_latitude BETWEEN -90 AND 90
            AND delivery_longitude IS NOT NULL AND delivery_longitude BETWEEN -180 AND 180)
    )
);

CREATE TABLE order_items (
    id TEXT PRIMARY KEY,
    order_id TEXT NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
    menu_item_id TEXT REFERENCES menu_items(id) ON DELETE SET NULL,
    item_name VARCHAR(160) NOT NULL,
    unit_price NUMERIC(10,2) NOT NULL CHECK (unit_price >= 0),
    quantity INTEGER NOT NULL CHECK (quantity BETWEEN 1 AND 20),
    line_total NUMERIC(10,2) NOT NULL CHECK (line_total >= 0)
);

CREATE INDEX ix_orders_customer_created ON orders (customer_id, created_at DESC);
CREATE INDEX ix_orders_vendor_status_created ON orders (vendor_id, status, created_at DESC);
CREATE INDEX ix_order_items_order ON order_items (order_id);


