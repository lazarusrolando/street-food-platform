CREATE TABLE vendor_checkout_offers (
    vendor_id TEXT PRIMARY KEY REFERENCES vendors(id) ON DELETE CASCADE,
    id TEXT NOT NULL UNIQUE,
    discount_paise INTEGER NOT NULL CHECK(discount_paise BETWEEN 100 AND 10000000),
    minimum_paise INTEGER NOT NULL CHECK(minimum_paise > discount_paise AND minimum_paise <= 100000000),
    expires_at INTEGER NOT NULL
);
ALTER TABLE orders ADD COLUMN offer_id TEXT;
ALTER TABLE orders ADD COLUMN discount_paise INTEGER NOT NULL DEFAULT 0
    CHECK(discount_paise >= 0 AND discount_paise <= round(subtotal * 100)
          AND (discount_paise = 0 OR offer_id IS NOT NULL));
