CREATE TABLE vendor_scheduled_offers (
    id TEXT PRIMARY KEY,
    vendor_id TEXT NOT NULL REFERENCES vendors(id) ON DELETE CASCADE,
    discount_paise INTEGER NOT NULL CHECK(discount_paise BETWEEN 100 AND 10000000),
    minimum_paise INTEGER NOT NULL CHECK(minimum_paise > discount_paise AND minimum_paise <= 100000000),
    starts_at INTEGER NOT NULL,
    expires_at INTEGER NOT NULL CHECK(expires_at > starts_at)
);
CREATE INDEX ix_vendor_scheduled_offer_window ON vendor_scheduled_offers(vendor_id,starts_at,expires_at);
