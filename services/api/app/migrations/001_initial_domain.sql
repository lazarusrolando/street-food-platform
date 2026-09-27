CREATE TABLE users (
    id TEXT PRIMARY KEY,
    phone_number VARCHAR(32) UNIQUE,
    email VARCHAR(320) UNIQUE,
    password_hash VARCHAR(255),
    display_name VARCHAR(120) NOT NULL,
    preferred_language VARCHAR(12) NOT NULL DEFAULT 'en',
    platform_role VARCHAR(20) NOT NULL DEFAULT 'user'
        CHECK (platform_role IN ('user', 'moderator', 'admin')),
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT ck_users_contact CHECK (phone_number IS NOT NULL OR email IS NOT NULL)
);

CREATE TABLE vendors (
    id TEXT PRIMARY KEY,
    name VARCHAR(180) NOT NULL,
    slug VARCHAR(200) NOT NULL UNIQUE,
    vendor_type VARCHAR(24) NOT NULL
        CHECK (vendor_type IN ('cart','stall','dhaba','mess','tiffin','food_truck','shop','temporary')),
    description TEXT,
    verification_level VARCHAR(32) NOT NULL DEFAULT 'unverified'
        CHECK (verification_level IN ('unverified','community_added','community_verified','platform_verified')),
    currency VARCHAR(3) NOT NULL DEFAULT 'INR',
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE vendor_users (
    vendor_id TEXT NOT NULL REFERENCES vendors(id) ON DELETE CASCADE,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    role VARCHAR(16) NOT NULL DEFAULT 'owner' CHECK (role IN ('owner','manager')),
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (vendor_id, user_id)
);

CREATE TABLE vendor_locations (
    id TEXT PRIMARY KEY,
    vendor_id TEXT NOT NULL REFERENCES vendors(id) ON DELETE CASCADE,
    location_type VARCHAR(16) NOT NULL CHECK (location_type IN ('fixed','scheduled','live')),
    latitude REAL NOT NULL,
    longitude REAL NOT NULL,
    label VARCHAR(180),
    accuracy_m INTEGER CHECK (accuracy_m IS NULL OR accuracy_m >= 0),
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    recorded_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    expires_at TEXT
);

CREATE TABLE vendor_schedules (
    id TEXT PRIMARY KEY,
    vendor_id TEXT NOT NULL REFERENCES vendors(id) ON DELETE CASCADE,
    location_id TEXT REFERENCES vendor_locations(id) ON DELETE SET NULL,
    day_of_week INTEGER NOT NULL CHECK (day_of_week BETWEEN 0 AND 6),
    start_time TIME NOT NULL,
    end_time TIME NOT NULL,
    timezone VARCHAR(64) NOT NULL DEFAULT 'Asia/Kolkata',
    valid_from DATE,
    valid_until DATE,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    CONSTRAINT ck_vendor_schedule_time CHECK (start_time <> end_time)
);

CREATE TABLE vendor_status (
    vendor_id TEXT PRIMARY KEY REFERENCES vendors(id) ON DELETE CASCADE,
    status VARCHAR(24) NOT NULL DEFAULT 'location_unknown'
        CHECK (status IN ('open','closed','temporarily_closed','sold_out','location_unknown')),
    note VARCHAR(240),
    updated_by_user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE menu_categories (
    id TEXT PRIMARY KEY,
    vendor_id TEXT NOT NULL REFERENCES vendors(id) ON DELETE CASCADE,
    name VARCHAR(100) NOT NULL,
    position INTEGER NOT NULL DEFAULT 0,
    is_active BOOLEAN NOT NULL DEFAULT TRUE
);

CREATE TABLE menu_items (
    id TEXT PRIMARY KEY,
    vendor_id TEXT NOT NULL REFERENCES vendors(id) ON DELETE CASCADE,
    category_id TEXT REFERENCES menu_categories(id) ON DELETE SET NULL,
    name VARCHAR(160) NOT NULL,
    description TEXT,
    price NUMERIC(10,2) NOT NULL CHECK (price >= 0),
    currency VARCHAR(3) NOT NULL DEFAULT 'INR',
    is_vegetarian BOOLEAN,
    spice_level INTEGER CHECK (spice_level IS NULL OR spice_level BETWEEN 0 AND 5),
    is_available BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE reviews (
    id TEXT PRIMARY KEY,
    vendor_id TEXT NOT NULL REFERENCES vendors(id) ON DELETE CASCADE,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    food_rating INTEGER NOT NULL CHECK (food_rating BETWEEN 1 AND 5),
    hygiene_rating INTEGER NOT NULL CHECK (hygiene_rating BETWEEN 1 AND 5),
    value_rating INTEGER NOT NULL CHECK (value_rating BETWEEN 1 AND 5),
    comment TEXT,
    status VARCHAR(16) NOT NULL DEFAULT 'visible' CHECK (status IN ('visible','pending','hidden')),
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uq_reviews_vendor_user UNIQUE (vendor_id, user_id)
);

CREATE TABLE favorites (
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    vendor_id TEXT NOT NULL REFERENCES vendors(id) ON DELETE CASCADE,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (user_id, vendor_id)
);

CREATE TABLE reports (
    id TEXT PRIMARY KEY,
    reporter_user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    target_type VARCHAR(16) NOT NULL CHECK (target_type IN ('vendor','review','menu_item','location')),
    target_id TEXT NOT NULL,
    reason VARCHAR(32) NOT NULL CHECK (reason IN ('incorrect_location','incorrect_menu','incorrect_price','fake_vendor','spam','offensive_review','fraud','unsafe_food','other')),
    details TEXT,
    status VARCHAR(16) NOT NULL DEFAULT 'open'
        CHECK (status IN ('open','under_review','resolved','rejected')),
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX ix_vendors_name ON vendors (name);
CREATE INDEX ix_vendor_locations_vendor_id ON vendor_locations (vendor_id);
CREATE INDEX ix_vendor_schedules_vendor_id ON vendor_schedules (vendor_id);
CREATE INDEX ix_menu_categories_vendor_id ON menu_categories (vendor_id);
CREATE INDEX ix_menu_items_vendor_id ON menu_items (vendor_id);
CREATE INDEX ix_menu_items_name ON menu_items (name);
CREATE INDEX ix_reviews_vendor_id ON reviews (vendor_id);
CREATE INDEX ix_reports_reporter_user_id ON reports (reporter_user_id);
CREATE INDEX ix_reports_status ON reports (status);

