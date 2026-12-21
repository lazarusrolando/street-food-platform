CREATE TABLE fresh_batch_follows (
    vendor_id TEXT NOT NULL REFERENCES vendors(id) ON DELETE CASCADE,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    PRIMARY KEY (vendor_id, user_id)
);
CREATE INDEX ix_fresh_batch_follows_user ON fresh_batch_follows(user_id);
CREATE TABLE fresh_batches (
    id TEXT PRIMARY KEY,
    menu_item_id TEXT NOT NULL REFERENCES menu_items(id) ON DELETE CASCADE,
    published_at INTEGER NOT NULL,
    expires_at INTEGER NOT NULL CHECK (expires_at > published_at),
    ended_at INTEGER
);
CREATE INDEX ix_fresh_batches_item ON fresh_batches(menu_item_id, expires_at);
ALTER TABLE notifications ADD COLUMN fresh_batch_id TEXT REFERENCES fresh_batches(id) ON DELETE CASCADE;
CREATE INDEX ix_notifications_fresh_batch ON notifications(fresh_batch_id) WHERE fresh_batch_id IS NOT NULL;
CREATE TRIGGER end_batches_on_item_unavailable
AFTER UPDATE OF is_available ON menu_items WHEN NEW.is_available = 0
BEGIN
    UPDATE fresh_batches SET ended_at = unixepoch() WHERE menu_item_id = NEW.id AND ended_at IS NULL;
END;
CREATE TRIGGER end_batches_on_shop_deactivation
AFTER UPDATE OF is_active ON vendors WHEN NEW.is_active = 0
BEGIN
    UPDATE fresh_batches SET ended_at = unixepoch() WHERE ended_at IS NULL
    AND menu_item_id IN (SELECT id FROM menu_items WHERE vendor_id = NEW.id);
END;
