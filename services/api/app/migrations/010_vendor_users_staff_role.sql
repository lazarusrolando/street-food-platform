-- Allow 'staff' role in vendor_users table
-- SQLite doesn't support ALTER TABLE ... DROP CONSTRAINT, so we recreate the table

CREATE TABLE vendor_users_new (
    vendor_id TEXT NOT NULL REFERENCES vendors(id) ON DELETE CASCADE,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    role VARCHAR(16) NOT NULL DEFAULT 'owner' CHECK (role IN ('owner','manager','staff')),
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (vendor_id, user_id)
);

INSERT INTO vendor_users_new (vendor_id, user_id, role, created_at)
SELECT vendor_id, user_id, role, created_at FROM vendor_users;

DROP TABLE vendor_users;

ALTER TABLE vendor_users_new RENAME TO vendor_users;
