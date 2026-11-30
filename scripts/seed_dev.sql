-- Development seed data for Namma Saapadu
-- Creates test vendors, menu items, and recent orders for trending computation

-- Clear existing test data (keep real vendor registrations)
DELETE FROM order_items WHERE order_id IN (SELECT id FROM orders WHERE customer_id = '00000000-0000-0000-0000-000000000001');
DELETE FROM orders WHERE customer_id = '00000000-0000-0000-0000-000000000001';
DELETE FROM dish_trending_snapshots;
DELETE FROM vendor_locations WHERE vendor_id IN (
    SELECT id FROM vendors WHERE name LIKE 'Test%' OR name LIKE 'Demo%'
);
DELETE FROM menu_items WHERE vendor_id IN (
    SELECT id FROM vendors WHERE name LIKE 'Test%' OR name LIKE 'Demo%'
);
DELETE FROM vendors WHERE name LIKE 'Test%' OR name LIKE 'Demo%';
DELETE FROM users WHERE id = '00000000-0000-0000-0000-000000000001';

-- Test user
INSERT INTO users (id, phone_number, display_name, password_hash, is_active, created_at)
VALUES ('00000000-0000-0000-0000-000000000001', '+919876543210', 'Test User', 'dummy_hash', TRUE, datetime('now'));

-- Note: orders table uses customer_id, not user_id
-- Note: order_items uses item_name, unit_price, quantity, line_total (no total_price, no created_at)

-- Test vendors with locations near Chennai (13.0827, 80.2707)
-- Vendor 1: Murugan Idli Shop
INSERT INTO vendors (id, name, slug, vendor_type, description, is_active, created_at)
VALUES (
    'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa1',
    'Test Murugan Idli Shop',
    'test-murugan-idli-shop',
    'tiffin',
    'Famous for fluffy idlis and crispy dosas since 1985',
    TRUE,
    datetime('now')
);

INSERT INTO vendor_locations (id, vendor_id, latitude, longitude, location_type, label, is_active, recorded_at, expires_at)
VALUES (
    'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbb1',
    'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa1',
    13.0358, 80.2676, 'fixed',
    'Main outlet',
    TRUE,
    datetime('now'),
    datetime('now', '+1 year')
);

-- Menu items for Murugan Idli Shop
INSERT INTO menu_items (id, vendor_id, category_id, name, description, price, currency, is_vegetarian, spice_level, prep_time_minutes, is_available, serving_size, is_house_special, created_at)
VALUES
('cccccccc-cccc-cccc-cccc-cccccccccc01', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa1', NULL, 'Plain Idli (4 pcs)', 'Steamed rice cakes with sambar & chutney', 40.00, 'INR', TRUE, 1, 5, TRUE, '4 pcs', FALSE, datetime('now')),
('cccccccc-cccc-cccc-cccc-cccccccccc02', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa1', NULL, 'Masala Dosa', 'Crispy rice crepe with potato filling', 80.00, 'INR', TRUE, 2, 8, TRUE, '1 pc', TRUE, datetime('now')),
('cccccccc-cccc-cccc-cccc-cccccccccc03', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa1', NULL, 'Medu Vada (2 pcs)', 'Crispy lentil donuts with coconut chutney', 50.00, 'INR', TRUE, 2, 6, TRUE, '2 pcs', FALSE, datetime('now')),
('cccccccc-cccc-cccc-cccc-cccccccccc04', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa1', NULL, 'Filter Coffee', 'Traditional South Indian filter coffee', 25.00, 'INR', TRUE, 0, 3, TRUE, '1 cup', FALSE, datetime('now'));

-- Vendor 2: Kumar Biryani House
INSERT INTO vendors (id, name, slug, vendor_type, description, is_active, created_at)
VALUES (
    'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa2',
    'Test Kumar Biryani House',
    'test-kumar-biryani-house',
    'shop',
    'Authentic Dum biryani cooked in clay pots',
    TRUE,
    datetime('now')
);

INSERT INTO vendor_locations (id, vendor_id, latitude, longitude, location_type, label, is_active, recorded_at, expires_at)
VALUES (
    'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbb2',
    'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa2',
    13.0450, 80.2580, 'fixed',
    'Main outlet',
    TRUE,
    datetime('now'),
    datetime('now', '+1 year')
);

INSERT INTO menu_items (id, vendor_id, category_id, name, description, price, currency, is_vegetarian, spice_level, prep_time_minutes, is_available, serving_size, is_house_special, created_at)
VALUES
('cccccccc-cccc-cccc-cccc-cccccccccc05', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa2', NULL, 'Chicken Biryani', 'Fragrant basmati rice with tender chicken', 180.00, 'INR', FALSE, 3, 20, TRUE, '1 plate', TRUE, datetime('now')),
('cccccccc-cccc-cccc-cccc-cccccccccc06', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa2', NULL, 'Mutton Biryani', 'Slow-cooked mutton with aromatic spices', 220.00, 'INR', FALSE, 3, 25, TRUE, '1 plate', FALSE, datetime('now')),
('cccccccc-cccc-cccc-cccc-cccccccccc07', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa2', NULL, 'Veg Biryani', 'Mixed vegetables with basmati rice', 140.00, 'INR', TRUE, 2, 18, TRUE, '1 plate', FALSE, datetime('now')),
('cccccccc-cccc-cccc-cccc-cccccccccc08', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa2', NULL, 'Raita', 'Cooling yogurt with cucumber & mint', 30.00, 'INR', TRUE, 0, 2, TRUE, '1 bowl', FALSE, datetime('now'));

-- Vendor 3: Sri Krishna Chaat Corner
INSERT INTO vendors (id, name, slug, vendor_type, description, is_active, created_at)
VALUES (
    'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa3',
    'Test Sri Krishna Chaat Corner',
    'test-sri-krishna-chaat-corner',
    'cart',
    'Best street chaat in town - pani puri, bhel, sev puri',
    TRUE,
    datetime('now')
);

INSERT INTO vendor_locations (id, vendor_id, latitude, longitude, location_type, label, is_active, recorded_at, expires_at)
VALUES (
    'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbb3',
    'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa3',
    13.0280, 80.2720, 'fixed',
    'Beach side cart',
    TRUE,
    datetime('now'),
    datetime('now', '+1 year')
);

INSERT INTO menu_items (id, vendor_id, category_id, name, description, price, currency, is_vegetarian, spice_level, prep_time_minutes, is_available, serving_size, is_house_special, created_at)
VALUES
('cccccccc-cccc-cccc-cccc-cccccccccc09', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa3', NULL, 'Pani Puri (6 pcs)', 'Crispy puris with spicy mint water', 40.00, 'INR', TRUE, 4, 3, TRUE, '6 pcs', TRUE, datetime('now')),
('cccccccc-cccc-cccc-cccc-cccccccccc10', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa3', NULL, 'Bhel Puri', 'Puffed rice with tangy tamarind chutney', 50.00, 'INR', TRUE, 3, 4, TRUE, '1 plate', FALSE, datetime('now')),
('cccccccc-cccc-cccc-cccc-cccccccccc11', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa3', NULL, 'Sev Puri', 'Crispy puris topped with sev & chutneys', 55.00, 'INR', TRUE, 3, 4, TRUE, '1 plate', FALSE, datetime('now')),
('cccccccc-cccc-cccc-cccc-cccccccccc12', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa3', NULL, 'Dahi Puri', 'Puris filled with yogurt & chutneys', 60.00, 'INR', TRUE, 2, 4, TRUE, '1 plate', FALSE, datetime('now'));

-- Vendor 4: Chennai Night Mess
INSERT INTO vendors (id, name, slug, vendor_type, description, is_active, created_at)
VALUES (
    'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa4',
    'Test Chennai Night Mess',
    'test-chennai-night-mess',
    'mess',
    'Late night comfort food - parottas, kothu, curries',
    TRUE,
    datetime('now')
);

INSERT INTO vendor_locations (id, vendor_id, latitude, longitude, location_type, label, is_active, recorded_at, expires_at)
VALUES (
    'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbb4',
    'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa4',
    13.0550, 80.2480, 'fixed',
    'Main outlet',
    TRUE,
    datetime('now'),
    datetime('now', '+1 year')
);

INSERT INTO menu_items (id, vendor_id, category_id, name, description, price, currency, is_vegetarian, spice_level, prep_time_minutes, is_available, serving_size, is_house_special, created_at)
VALUES
('cccccccc-cccc-cccc-cccc-cccccccccc13', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa4', NULL, 'Chicken Kothu Parotta', 'Shredded parotta with chicken & spices', 120.00, 'INR', FALSE, 3, 12, TRUE, '1 plate', TRUE, datetime('now')),
('cccccccc-cccc-cccc-cccc-cccccccccc14', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa4', NULL, 'Mutton Chukka', 'Dry fried mutton with pepper & curry leaves', 160.00, 'INR', FALSE, 4, 15, TRUE, '1 plate', FALSE, datetime('now')),
('cccccccc-cccc-cccc-cccc-cccccccccc15', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa4', NULL, 'Veg Kothu Parotta', 'Shredded parotta with mixed vegetables', 90.00, 'INR', TRUE, 2, 10, TRUE, '1 plate', FALSE, datetime('now')),
('cccccccc-cccc-cccc-cccc-cccccccccc16', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa4', NULL, 'Egg Parotta', 'Flaky parotta with egg curry', 70.00, 'INR', FALSE, 2, 8, TRUE, '1 plate', FALSE, datetime('now'));

-- Vendor 5: Filter Coffee Cart (live location)
INSERT INTO vendors (id, name, slug, vendor_type, description, is_active, created_at)
VALUES (
    'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa5',
    'Test Filter Coffee Cart',
    'test-filter-coffee-cart',
    'cart',
    'Fresh filter coffee on wheels',
    TRUE,
    datetime('now')
);

INSERT INTO vendor_locations (id, vendor_id, latitude, longitude, location_type, label, is_active, recorded_at, expires_at)
VALUES (
    'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbb5',
    'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa5',
    13.0380, 80.2650, 'live',
    'Morning spot',
    TRUE,
    datetime('now'),
    datetime('now', '+4 hours')
);

INSERT INTO menu_items (id, vendor_id, category_id, name, description, price, currency, is_vegetarian, spice_level, prep_time_minutes, is_available, serving_size, is_house_special, created_at)
VALUES
('cccccccc-cccc-cccc-cccc-cccccccccc17', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa5', NULL, 'Filter Coffee', 'Traditional filter coffee', 20.00, 'INR', TRUE, 0, 2, TRUE, '1 cup', TRUE, datetime('now')),
('cccccccc-cccc-cccc-cccc-cccccccccc18', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa5', NULL, 'Masala Chai', 'Spiced Indian tea', 15.00, 'INR', TRUE, 1, 3, TRUE, '1 cup', FALSE, datetime('now')),
('cccccccc-cccc-cccc-cccc-cccccccccc19', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa5', NULL, 'Hot Milk', 'Plain hot milk', 10.00, 'INR', TRUE, 0, 1, TRUE, '1 cup', FALSE, datetime('now'));

-- Now create RECENT ORDERS (within last 2 hours) for trending computation
-- Order 1: Murugan Idli Shop - 15 minutes ago (30m window)
INSERT INTO orders (id, customer_id, vendor_id, status, fulfillment_type, payment_method, subtotal, delivery_fee, total, created_at, updated_at)
VALUES
('dddddddd-dddd-dddd-dddd-dddddddddd01', '00000000-0000-0000-0000-000000000001', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa1', 'completed', 'pickup', 'pay_at_vendor', 120.00, 0, 120.00, datetime('now', '-15 minutes'), datetime('now', '-15 minutes'));

INSERT INTO order_items (id, order_id, menu_item_id, item_name, unit_price, quantity, line_total)
VALUES
('eeeeeeee-eeee-eeee-eeee-eeeeeeeeee01', 'dddddddd-dddd-dddd-dddd-dddddddddd01', 'cccccccc-cccc-cccc-cccc-cccccccccc01', 'Plain Idli (4 pcs)', 40.00, 2, 80.00),  -- 2x Plain Idli
('eeeeeeee-eeee-eeee-eeee-eeeeeeeeee02', 'dddddddd-dddd-dddd-dddd-dddddddddd01', 'cccccccc-cccc-cccc-cccc-cccccccccc04', 'Filter Coffee', 25.00, 1, 25.00),  -- 1x Filter Coffee
('eeeeeeee-eeee-eeee-eeee-eeeeeeeeee03', 'dddddddd-dddd-dddd-dddd-dddddddddd01', 'cccccccc-cccc-cccc-cccc-cccccccccc03', 'Medu Vada (2 pcs)', 50.00, 1, 50.00);  -- 1x Medu Vada (total 155, but let's say discount)

-- Order 2: Murugan Idli Shop - 20 minutes ago (30m window)
INSERT INTO orders (id, customer_id, vendor_id, status, fulfillment_type, payment_method, subtotal, delivery_fee, total, created_at, updated_at)
VALUES
('dddddddd-dddd-dddd-dddd-dddddddddd02', '00000000-0000-0000-0000-000000000001', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa1', 'completed', 'pickup', 'pay_at_vendor', 105.00, 0, 105.00, datetime('now', '-20 minutes'), datetime('now', '-20 minutes'));

INSERT INTO order_items (id, order_id, menu_item_id, item_name, unit_price, quantity, line_total)
VALUES
('eeeeeeee-eeee-eeee-eeee-eeeeeeeeee04', 'dddddddd-dddd-dddd-dddd-dddddddddd02', 'cccccccc-cccc-cccc-cccc-cccccccccc01', 'Plain Idli (4 pcs)', 40.00, 1, 40.00),
('eeeeeeee-eeee-eeee-eeee-eeeeeeeeee05', 'dddddddd-dddd-dddd-dddd-dddddddddd02', 'cccccccc-cccc-cccc-cccc-cccccccccc02', 'Masala Dosa', 80.00, 1, 80.00);  -- 1x Masala Dosa

-- Order 3: Kumar Biryani House - 10 minutes ago (30m window)
INSERT INTO orders (id, customer_id, vendor_id, status, fulfillment_type, payment_method, subtotal, delivery_fee, total, created_at, updated_at)
VALUES
('dddddddd-dddd-dddd-dddd-dddddddddd03', '00000000-0000-0000-0000-000000000001', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa2', 'completed', 'pickup', 'pay_at_vendor', 400.00, 0, 400.00, datetime('now', '-10 minutes'), datetime('now', '-10 minutes'));

INSERT INTO order_items (id, order_id, menu_item_id, item_name, unit_price, quantity, line_total)
VALUES
('eeeeeeee-eeee-eeee-eeee-eeeeeeeeee06', 'dddddddd-dddd-dddd-dddd-dddddddddd03', 'cccccccc-cccc-cccc-cccc-cccccccccc05', 'Chicken Biryani', 180.00, 2, 360.00),  -- 2x Chicken Biryani
('eeeeeeee-eeee-eeee-eeee-eeeeeeeeee07', 'dddddddd-dddd-dddd-dddd-dddddddddd03', 'cccccccc-cccc-cccc-cccc-cccccccccc08', 'Raita', 30.00, 1, 30.00);  -- 1x Raita

-- Order 4: Kumar Biryani House - 45 minutes ago (2h window only)
INSERT INTO orders (id, customer_id, vendor_id, status, fulfillment_type, payment_method, subtotal, delivery_fee, total, created_at, updated_at)
VALUES
('dddddddd-dddd-dddd-dddd-dddddddddd04', '00000000-0000-0000-0000-000000000001', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa2', 'completed', 'pickup', 'pay_at_vendor', 220.00, 0, 220.00, datetime('now', '-45 minutes'), datetime('now', '-45 minutes'));

INSERT INTO order_items (id, order_id, menu_item_id, item_name, unit_price, quantity, line_total)
VALUES
('eeeeeeee-eeee-eeee-eeee-eeeeeeeeee08', 'dddddddd-dddd-dddd-dddd-dddddddddd04', 'cccccccc-cccc-cccc-cccc-cccccccccc06', 'Mutton Biryani', 220.00, 1, 220.00);  -- 1x Mutton Biryani

-- Order 5: Sri Krishna Chaat Corner - 5 minutes ago (30m window)
INSERT INTO orders (id, customer_id, vendor_id, status, fulfillment_type, payment_method, subtotal, delivery_fee, total, created_at, updated_at)
VALUES
('dddddddd-dddd-dddd-dddd-dddddddddd05', '00000000-0000-0000-0000-000000000001', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa3', 'completed', 'pickup', 'pay_at_vendor', 145.00, 0, 145.00, datetime('now', '-5 minutes'), datetime('now', '-5 minutes'));

INSERT INTO order_items (id, order_id, menu_item_id, item_name, unit_price, quantity, line_total)
VALUES
('eeeeeeee-eeee-eeee-eeee-eeeeeeeeee09', 'dddddddd-dddd-dddd-dddd-dddddddddd05', 'cccccccc-cccc-cccc-cccc-cccccccccc09', 'Pani Puri (6 pcs)', 40.00, 2, 80.00),  -- 2x Pani Puri
('eeeeeeee-eeee-eeee-eeee-eeeeeeeeee10', 'dddddddd-dddd-dddd-dddd-dddddddddd05', 'cccccccc-cccc-cccc-cccc-cccccccccc10', 'Bhel Puri', 50.00, 1, 50.00),  -- 1x Bhel Puri
('eeeeeeee-eeee-eeee-eeee-eeeeeeeeee11', 'dddddddd-dddd-dddd-dddd-dddddddddd05', 'cccccccc-cccc-cccc-cccc-cccccccccc11', 'Sev Puri', 55.00, 1, 55.00);  -- 1x Sev Puri

-- Order 6: Sri Krishna Chaat Corner - 90 minutes ago (2h window only)
INSERT INTO orders (id, customer_id, vendor_id, status, fulfillment_type, payment_method, subtotal, delivery_fee, total, created_at, updated_at)
VALUES
('dddddddd-dddd-dddd-dddd-dddddddddd06', '00000000-0000-0000-0000-000000000001', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa3', 'completed', 'pickup', 'pay_at_vendor', 60.00, 0, 60.00, datetime('now', '-90 minutes'), datetime('now', '-90 minutes'));

INSERT INTO order_items (id, order_id, menu_item_id, item_name, unit_price, quantity, line_total)
VALUES
('eeeeeeee-eeee-eeee-eeee-eeeeeeeeee12', 'dddddddd-dddd-dddd-dddd-dddddddddd06', 'cccccccc-cccc-cccc-cccc-cccccccccc12', 'Dahi Puri', 60.00, 1, 60.00);  -- 1x Dahi Puri

-- Order 7: Chennai Night Mess - 30 minutes ago (boundary of 30m)
INSERT INTO orders (id, customer_id, vendor_id, status, fulfillment_type, payment_method, subtotal, delivery_fee, total, created_at, updated_at)
VALUES
('dddddddd-dddd-dddd-dddd-dddddddddd07', '00000000-0000-0000-0000-000000000001', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa4', 'completed', 'pickup', 'pay_at_vendor', 230.00, 0, 230.00, datetime('now', '-30 minutes'), datetime('now', '-30 minutes'));

INSERT INTO order_items (id, order_id, menu_item_id, item_name, unit_price, quantity, line_total)
VALUES
('eeeeeeee-eeee-eeee-eeee-eeeeeeeeee13', 'dddddddd-dddd-dddd-dddd-dddddddddd07', 'cccccccc-cccc-cccc-cccc-cccccccccc13', 'Chicken Kothu Parotta', 120.00, 1, 120.00),  -- 1x Chicken Kothu
('eeeeeeee-eeee-eeee-eeee-eeeeeeeeee14', 'dddddddd-dddd-dddd-dddd-dddddddddd07', 'cccccccc-cccc-cccc-cccc-cccccccccc16', 'Egg Parotta', 70.00, 1, 70.00),  -- 1x Egg Parotta
('eeeeeeee-eeee-eeee-eeee-eeeeeeeeee15', 'dddddddd-dddd-dddd-dddd-dddddddddd07', 'cccccccc-cccc-cccc-cccc-cccccccccc15', 'Veg Kothu Parotta', 90.00, 1, 90.00);  -- 1x Veg Kothu (total 280, discount)

-- Order 8: Filter Coffee Cart - 2 minutes ago (30m window)
INSERT INTO orders (id, customer_id, vendor_id, status, fulfillment_type, payment_method, subtotal, delivery_fee, total, created_at, updated_at)
VALUES
('dddddddd-dddd-dddd-dddd-dddddddddd08', '00000000-0000-0000-0000-000000000001', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa5', 'completed', 'pickup', 'pay_at_vendor', 35.00, 0, 35.00, datetime('now', '-2 minutes'), datetime('now', '-2 minutes'));

INSERT INTO order_items (id, order_id, menu_item_id, item_name, unit_price, quantity, line_total)
VALUES
('eeeeeeee-eeee-eeee-eeee-eeeeeeeeee16', 'dddddddd-dddd-dddd-dddd-dddddddddd08', 'cccccccc-cccc-cccc-cccc-cccccccccc17', 'Filter Coffee', 20.00, 1, 20.00),
('eeeeeeee-eeee-eeee-eeee-eeeeeeeeee17', 'dddddddd-dddd-dddd-dddd-dddddddddd08', 'cccccccc-cccc-cccc-cccc-cccccccccc18', 'Masala Chai', 15.00, 1, 15.00);  -- 1x Chai

-- Order 9: Murugan Idli Shop - 75 minutes ago (2h window only)
INSERT INTO orders (id, customer_id, vendor_id, status, fulfillment_type, payment_method, subtotal, delivery_fee, total, created_at, updated_at)
VALUES
('dddddddd-dddd-dddd-dddd-dddddddddd09', '00000000-0000-0000-0000-000000000001', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa1', 'completed', 'pickup', 'pay_at_vendor', 65.00, 0, 65.00, datetime('now', '-75 minutes'), datetime('now', '-75 minutes'));

INSERT INTO order_items (id, order_id, menu_item_id, item_name, unit_price, quantity, line_total)
VALUES
('eeeeeeee-eeee-eeee-eeee-eeeeeeeeee18', 'dddddddd-dddd-dddd-dddd-dddddddddd09', 'cccccccc-cccc-cccc-cccc-cccccccccc01', 'Plain Idli (4 pcs)', 40.00, 1, 40.00),
('eeeeeeee-eeee-eeee-eeee-eeeeeeeeee19', 'dddddddd-dddd-dddd-dddd-dddddddddd09', 'cccccccc-cccc-cccc-cccc-cccccccccc04', 'Filter Coffee', 25.00, 1, 25.00);  -- 1x Idli + 1x Coffee

-- Order 10: Kumar Biryani House - 100 minutes ago (2h window only)
INSERT INTO orders (id, customer_id, vendor_id, status, fulfillment_type, payment_method, subtotal, delivery_fee, total, created_at, updated_at)
VALUES
('dddddddd-dddd-dddd-dddd-dddddddddd10', '00000000-0000-0000-0000-000000000001', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa2', 'completed', 'pickup', 'pay_at_vendor', 140.00, 0, 140.00, datetime('now', '-100 minutes'), datetime('now', '-100 minutes'));

INSERT INTO order_items (id, order_id, menu_item_id, item_name, unit_price, quantity, line_total)
VALUES
('eeeeeeee-eeee-eeee-eeee-eeeeeeeeee20', 'dddddddd-dddd-dddd-dddd-dddddddddd10', 'cccccccc-cccc-cccc-cccc-cccccccccc07', 'Veg Biryani', 140.00, 1, 140.00);  -- 1x Veg Biryani

-- Expected trending results after computation:
-- Murugan Idli: Plain Idli (4 qty 30m, 5 qty 2h), Masala Dosa (1 qty 30m, 1 qty 2h), Medu Vada (1 qty 30m), Filter Coffee (2 qty 30m, 3 qty 2h)
-- Kumar Biryani: Chicken Biryani (2 qty 30m, 2 qty 2h), Mutton Biryani (1 qty 2h), Veg Biryani (1 qty 2h), Raita (1 qty 30m)
-- Sri Krishna: Pani Puri (2 qty 30m, 2 qty 2h), Bhel Puri (1 qty 30m), Sev Puri (1 qty 30m), Dahi Puri (1 qty 2h)
-- Chennai Night Mess: Chicken Kothu (1 qty 30m), Egg Parotta (1 qty 30m), Veg Kothu (1 qty 30m)
-- Filter Coffee Cart: Filter Coffee (1 qty 30m), Masala Chai (1 qty 30m)

-- Top trending by 30m count:
-- 1. Plain Idli (4 qty 30m)
-- 2. Filter Coffee - Murugan (2 qty 30m) + Filter Coffee Cart (1 qty 30m) = different vendors so separate
-- 3. Pani Puri (2 qty 30m)
-- 4. Chicken Biryani (2 qty 30m)
-- 5. Chicken Kothu, Egg Parotta, Veg Kothu, Bhel Puri, Sev Puri, Masala Dosa, Medu Vada, Raita, Masala Chai (all 1 qty 30m)