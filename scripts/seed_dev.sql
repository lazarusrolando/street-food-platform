-- Development-only sample content. These locations are illustrative, not real vendor listings.
INSERT INTO vendors (id, name, slug, vendor_type, description, verification_level)
VALUES
 ('10000000-0000-4000-8000-000000000001', 'Sample Marina Sundal Cart', 'sample-marina-sundal-cart', 'cart', '[DEVELOPMENT SEED] Sample listing near the Marina.', 'community_added'),
 ('10000000-0000-4000-8000-000000000002', 'Sample Mandaveli Dosa Stall', 'sample-mandaveli-dosa-stall', 'stall', '[DEVELOPMENT SEED] Sample breakfast and dosa menu.', 'unverified'),
 ('10000000-0000-4000-8000-000000000003', 'Sample Mylapore Meals', 'sample-mylapore-meals', 'mess', '[DEVELOPMENT SEED] Sample affordable lunch menu.', 'unverified')
ON CONFLICT (id) DO NOTHING;

INSERT INTO vendor_status (vendor_id, status, updated_at)
VALUES
 ('10000000-0000-4000-8000-000000000001', 'open', CURRENT_TIMESTAMP),
 ('10000000-0000-4000-8000-000000000002', 'open', CURRENT_TIMESTAMP),
 ('10000000-0000-4000-8000-000000000003', 'closed', CURRENT_TIMESTAMP)
ON CONFLICT (vendor_id) DO NOTHING;

INSERT INTO vendor_locations (id, vendor_id, location_type, latitude, longitude, label)
VALUES
 ('20000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000001', 'fixed', 13.0500, 80.2837, 'Marina Beach - sample point'),
 ('20000000-0000-4000-8000-000000000002', '10000000-0000-4000-8000-000000000002', 'fixed', 13.0358, 80.2676, 'Mandaveli - sample point'),
 ('20000000-0000-4000-8000-000000000003', '10000000-0000-4000-8000-000000000003', 'fixed', 13.0368, 80.2642, 'Mylapore - sample point')
ON CONFLICT (id) DO NOTHING;

INSERT INTO menu_categories (id, vendor_id, name, position)
VALUES
 ('30000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000001', 'Snacks', 1),
 ('30000000-0000-4000-8000-000000000002', '10000000-0000-4000-8000-000000000002', 'Breakfast', 1),
 ('30000000-0000-4000-8000-000000000003', '10000000-0000-4000-8000-000000000003', 'Meals', 1)
ON CONFLICT (id) DO NOTHING;

INSERT INTO menu_items (id, vendor_id, category_id, name, description, price, is_vegetarian, is_available)
VALUES
 ('40000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000001', '30000000-0000-4000-8000-000000000001', 'Sundal cup', 'Sample portion', 30, TRUE, TRUE),
 ('40000000-0000-4000-8000-000000000002', '10000000-0000-4000-8000-000000000002', '30000000-0000-4000-8000-000000000002', 'Idli (2 pcs)', 'Sample menu item', 30, TRUE, TRUE),
 ('40000000-0000-4000-8000-000000000003', '10000000-0000-4000-8000-000000000002', '30000000-0000-4000-8000-000000000002', 'Masala dosa', 'Sample menu item', 60, TRUE, TRUE),
 ('40000000-0000-4000-8000-000000000004', '10000000-0000-4000-8000-000000000003', '30000000-0000-4000-8000-000000000003', 'South Indian meals', 'Sample menu item', 90, TRUE, TRUE)
ON CONFLICT (id) DO NOTHING;


