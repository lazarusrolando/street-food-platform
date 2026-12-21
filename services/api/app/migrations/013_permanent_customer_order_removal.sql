ALTER TABLE orders ADD COLUMN customer_history_permanent INTEGER NOT NULL DEFAULT 0
  CHECK(customer_history_permanent IN (0,1) AND (customer_history_permanent = 0 OR customer_hidden = 1));
