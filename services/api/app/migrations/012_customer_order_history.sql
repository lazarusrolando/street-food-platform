ALTER TABLE orders ADD COLUMN customer_hidden INTEGER NOT NULL DEFAULT 0 CHECK(customer_hidden IN (0,1));
CREATE INDEX IF NOT EXISTS idx_orders_customer_history ON orders(customer_id, customer_hidden, created_at DESC, id DESC);
