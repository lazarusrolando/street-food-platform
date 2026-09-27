CREATE TABLE verification_records (
    id TEXT PRIMARY KEY,
    vendor_id TEXT NOT NULL REFERENCES vendors(id) ON DELETE CASCADE,
    verification_level VARCHAR(32) NOT NULL
        CHECK (verification_level IN ('community_added','community_verified','platform_verified','unverified')),
    note TEXT,
    reviewed_by_user_id TEXT NOT NULL REFERENCES users(id),
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE moderation_audit (
    id TEXT PRIMARY KEY,
    actor_user_id TEXT NOT NULL REFERENCES users(id),
    action VARCHAR(64) NOT NULL,
    target_type VARCHAR(32) NOT NULL,
    target_id TEXT NOT NULL,
    details TEXT NOT NULL DEFAULT '{}',
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX ix_verification_records_vendor_created ON verification_records (vendor_id, created_at DESC);
CREATE INDEX ix_moderation_audit_created ON moderation_audit (created_at DESC);

