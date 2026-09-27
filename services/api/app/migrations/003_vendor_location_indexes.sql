CREATE UNIQUE INDEX uq_vendor_locations_fixed
    ON vendor_locations (vendor_id) WHERE location_type = 'fixed';

CREATE UNIQUE INDEX uq_vendor_locations_live
    ON vendor_locations (vendor_id) WHERE location_type = 'live';

