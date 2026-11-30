ALTER TABLE menu_items
    ADD COLUMN prep_time_minutes INTEGER NOT NULL DEFAULT 10
    CHECK (prep_time_minutes BETWEEN 1 AND 240);

ALTER TABLE menu_items
    ADD COLUMN serving_size TEXT;

ALTER TABLE menu_items
    ADD COLUMN is_house_special INTEGER NOT NULL DEFAULT 0
    CHECK (is_house_special IN (0, 1));
