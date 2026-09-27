CREATE TABLE notification_preferences (
    user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    vendor_updates BOOLEAN NOT NULL DEFAULT TRUE,
    favorites BOOLEAN NOT NULL DEFAULT TRUE,
    promotions BOOLEAN NOT NULL DEFAULT FALSE,
    system BOOLEAN NOT NULL DEFAULT TRUE,
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE device_tokens (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    token VARCHAR(512) NOT NULL UNIQUE,
    platform VARCHAR(16) NOT NULL CHECK (platform IN ('android','ios')),
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    last_seen_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE notifications (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    category VARCHAR(24) NOT NULL CHECK (category IN ('vendor_updates','favorites','promotions','system','community')),
    title VARCHAR(180) NOT NULL,
    body VARCHAR(500) NOT NULL,
    data TEXT NOT NULL DEFAULT '{}',
    push_status VARCHAR(16) NOT NULL DEFAULT 'pending'
        CHECK (push_status IN ('pending','sending','sent','skipped','failed')),
    push_attempts INTEGER NOT NULL DEFAULT 0 CHECK (push_attempts >= 0),
    last_push_error VARCHAR(500),
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    read_at TEXT
);

CREATE INDEX ix_notifications_user_created ON notifications (user_id, created_at DESC);
CREATE INDEX ix_notifications_outbox ON notifications (created_at) WHERE push_status = 'pending';
CREATE INDEX ix_device_tokens_user_active ON device_tokens (user_id) WHERE is_active = TRUE;

