import uuid
from decimal import Decimal
from typing import Optional

from sqlite3 import Connection


def list_menu(connection: Connection, vendor_id: uuid.UUID) -> list[dict]:
    return connection.execute(
        """
        SELECT i.id, i.vendor_id, i.category_id, c.name AS category_name,
               i.name, i.description, i.price, i.currency, i.is_vegetarian,
               i.spice_level, i.prep_time_minutes, i.serving_size,
               i.is_house_special, i.is_available, i.updated_at
        FROM menu_items i
        LEFT JOIN menu_categories c ON c.id = i.category_id AND c.is_active = TRUE
        JOIN vendors v ON v.id = i.vendor_id AND v.is_active = TRUE
        WHERE i.vendor_id = %s
        ORDER BY COALESCE(c.position, 10000), c.name NULLS LAST, i.name, i.id
        """,
        (vendor_id,),
    ).fetchall()


def create_category(connection: Connection, vendor_id: uuid.UUID, name: str, position: int) -> dict:
    return connection.execute(
        """
        INSERT INTO menu_categories (id, vendor_id, name, position)
        VALUES (%s, %s, %s, %s)
        RETURNING id, vendor_id, name, position
        """,
        (uuid.uuid4(), vendor_id, name, position),
    ).fetchone()


def category_belongs_to_vendor(connection: Connection, category_id: uuid.UUID, vendor_id: uuid.UUID) -> bool:
    return connection.execute(
        "SELECT 1 FROM menu_categories WHERE id = %s AND vendor_id = %s AND is_active = TRUE",
        (category_id, vendor_id),
    ).fetchone() is not None


def create_menu_item(connection: Connection, vendor_id: uuid.UUID, fields: dict) -> dict:
    return connection.execute(
        """
        INSERT INTO menu_items
            (id, vendor_id, category_id, name, description, price, currency,
             is_vegetarian, spice_level, prep_time_minutes, serving_size,
             is_house_special, is_available)
        SELECT %s, v.id, %s, %s, %s, %s, v.currency, %s, %s, %s, %s, %s, %s
        FROM vendors v WHERE v.id = %s AND v.is_active = TRUE
        RETURNING id, vendor_id, category_id, name, description, price, currency,
                  is_vegetarian, spice_level, prep_time_minutes, serving_size,
                  is_house_special, is_available, updated_at
        """,
        (
            uuid.uuid4(), fields["category_id"], fields["name"], fields["description"],
            fields["price"], fields["is_vegetarian"], fields["spice_level"],
            fields["prep_time_minutes"], fields["serving_size"], fields["is_house_special"],
            fields["is_available"], vendor_id,
        ),
    ).fetchone()


def get_menu_item(connection: Connection, vendor_id: uuid.UUID, item_id: uuid.UUID) -> dict | None:
    return connection.execute(
        """
        SELECT i.id, i.vendor_id, i.category_id, c.name AS category_name,
               i.name, i.description, i.price, i.currency, i.is_vegetarian,
               i.spice_level, i.prep_time_minutes, i.serving_size,
               i.is_house_special, i.is_available, i.updated_at
        FROM menu_items i
        LEFT JOIN menu_categories c ON c.id = i.category_id AND c.is_active = TRUE
        JOIN vendors v ON v.id = i.vendor_id AND v.is_active = TRUE
        WHERE i.vendor_id = %s AND i.id = %s
        """,
        (vendor_id, item_id),
    ).fetchone()


def update_menu_item(connection: Connection, vendor_id: uuid.UUID, item_id: uuid.UUID, fields: dict) -> dict | None:
    if not fields:
        return get_menu_item(connection, vendor_id, item_id)
    allowed = {
        "category_id", "name", "description", "price", "is_vegetarian", "spice_level",
        "prep_time_minutes", "serving_size", "is_house_special", "is_available",
    }
    if not fields.keys() <= allowed:
        raise ValueError("Unsupported menu item fields")
    assignments = ", ".join(f"{column} = %s" for column in fields)
    connection.execute(
        f"UPDATE menu_items SET {assignments}, updated_at = now() WHERE vendor_id = %s AND id = %s",
        (*fields.values(), vendor_id, item_id),
    )
    return get_menu_item(connection, vendor_id, item_id)


def delete_menu_item(connection: Connection, vendor_id: uuid.UUID, item_id: uuid.UUID) -> bool:
    return connection.execute(
        "DELETE FROM menu_items WHERE vendor_id = %s AND id = %s RETURNING id",
        (vendor_id, item_id),
    ).fetchone() is not None


REVIEW_SELECT = """
    SELECT r.id, r.vendor_id, r.user_id, u.display_name,
           r.food_rating, r.hygiene_rating, r.value_rating,
           ((r.food_rating + r.hygiene_rating + r.value_rating)::float / 3) AS overall_rating,
           r.comment, r.created_at, r.updated_at,
           count(vote.user_id)::integer AS helpful_count
    FROM reviews r
    JOIN users u ON u.id = r.user_id AND u.is_active = TRUE
    LEFT JOIN review_helpful_votes vote ON vote.review_id = r.id
"""


def list_reviews(connection: Connection, vendor_id: uuid.UUID, limit: int, offset: int) -> list[dict]:
    return connection.execute(
        REVIEW_SELECT + """
        JOIN vendors v ON v.id = r.vendor_id AND v.is_active = TRUE
        WHERE r.vendor_id = %s AND r.status = 'visible'
        GROUP BY r.id, u.display_name
        ORDER BY r.created_at DESC, r.id
        LIMIT %s OFFSET %s
        """,
        (vendor_id, limit, offset),
    ).fetchall()


def create_review(connection: Connection, vendor_id: uuid.UUID, user_id: uuid.UUID, fields: dict) -> dict | None:
    review_id = uuid.uuid4()
    inserted = connection.execute(
        """
        INSERT INTO reviews (id, vendor_id, user_id, food_rating, hygiene_rating, value_rating, comment)
        SELECT %s, v.id, %s, %s, %s, %s, %s
        FROM vendors v WHERE v.id = %s AND v.is_active = TRUE
        ON CONFLICT (vendor_id, user_id) DO NOTHING
        RETURNING id
        """,
        (review_id, user_id, fields["food_rating"], fields["hygiene_rating"], fields["value_rating"], fields["comment"], vendor_id),
    ).fetchone()
    if inserted is None:
        return None
    return get_review(connection, vendor_id, review_id)


def get_review(connection: Connection, vendor_id: uuid.UUID, review_id: uuid.UUID) -> dict | None:
    return connection.execute(
        REVIEW_SELECT + """
        WHERE r.vendor_id = %s AND r.id = %s AND r.status = 'visible'
        GROUP BY r.id, u.display_name
        """,
        (vendor_id, review_id),
    ).fetchone()


def vendor_ratings(connection: Connection, vendor_id: uuid.UUID) -> dict | None:
    return connection.execute(
        """
        SELECT v.id AS vendor_id, count(r.id)::integer AS review_count,
               round(avg(r.food_rating)::numeric, 2)::float AS food_rating,
               round(avg(r.hygiene_rating)::numeric, 2)::float AS community_hygiene_rating,
               round(avg(r.value_rating)::numeric, 2)::float AS value_rating
        FROM vendors v LEFT JOIN reviews r ON r.vendor_id = v.id AND r.status = 'visible'
        WHERE v.id = %s AND v.is_active = TRUE
        GROUP BY v.id
        """,
        (vendor_id,),
    ).fetchone()


def add_helpful_vote(connection: Connection, review_id: uuid.UUID, user_id: uuid.UUID) -> bool:
    return connection.execute(
        """
        INSERT INTO review_helpful_votes (review_id, user_id)
        SELECT r.id, %s FROM reviews r WHERE r.id = %s AND r.status = 'visible'
        ON CONFLICT DO NOTHING RETURNING review_id
        """,
        (user_id, review_id),
    ).fetchone() is not None


def list_favorites(connection: Connection, user_id: uuid.UUID) -> list[dict]:
    return connection.execute(
        """
        SELECT v.id, v.name, v.slug, v.vendor_type, v.verification_level,
               COALESCE(s.status, 'location_unknown') AS status, f.created_at
        FROM favorites f JOIN vendors v ON v.id = f.vendor_id AND v.is_active = TRUE
        LEFT JOIN vendor_status s ON s.vendor_id = v.id
        WHERE f.user_id = %s ORDER BY f.created_at DESC, v.id
        """,
        (user_id,),
    ).fetchall()


def add_favorite(connection: Connection, user_id: uuid.UUID, vendor_id: uuid.UUID) -> bool:
    return connection.execute(
        """
        INSERT INTO favorites (user_id, vendor_id)
        SELECT %s, v.id FROM vendors v WHERE v.id = %s AND v.is_active = TRUE
        ON CONFLICT DO NOTHING RETURNING vendor_id
        """,
        (user_id, vendor_id),
    ).fetchone() is not None


def remove_favorite(connection: Connection, user_id: uuid.UUID, vendor_id: uuid.UUID) -> bool:
    return connection.execute(
        "DELETE FROM favorites WHERE user_id = %s AND vendor_id = %s RETURNING vendor_id",
        (user_id, vendor_id),
    ).fetchone() is not None


def search(
    connection: Connection,
    query: str,
    limit: int,
    latitude: float | None,
    longitude: float | None,
    stale_minutes: int,
    max_price: Decimal | None = None,
    vendor_type: str | None = None,
    availability: str | None = None,
) -> list[dict]:
    from app.repositories.locations import _distance_meters

    pattern = f"%{query.casefold()}%"
    rows = connection.execute(
        """
        SELECT 'vendor' AS result_type, v.id AS vendor_id, v.name AS vendor_name,
               v.vendor_type, v.verification_level, COALESCE(s.status, 'location_unknown') AS status,
               loc.latitude, loc.longitude, loc.location_type, loc.label AS location_label,
               loc.recorded_at AS location_updated_at,
               NULL AS menu_item_id, NULL AS menu_item_name, NULL AS price, v.currency
        FROM vendors v LEFT JOIN vendor_status s ON s.vendor_id = v.id
        LEFT JOIN vendor_locations loc ON loc.id = (
            SELECT l.id FROM vendor_locations l WHERE l.vendor_id = v.id AND l.is_active = TRUE
              AND (l.location_type = 'fixed' OR (l.location_type = 'live'
                AND datetime(l.expires_at) > CURRENT_TIMESTAMP
                AND datetime(l.recorded_at) >= datetime('now', '-' || %s || ' minutes')))
            ORDER BY CASE WHEN l.location_type = 'live' THEN 0 ELSE 1 END, l.recorded_at DESC LIMIT 1)
        WHERE v.is_active = TRUE AND (lower(v.name) LIKE %s OR lower(COALESCE(v.description, '')) LIKE %s)
          AND (%s IS NULL OR EXISTS (SELECT 1 FROM menu_items b WHERE b.vendor_id = v.id
                                      AND b.is_available = TRUE AND b.price <= %s))
          AND (%s IS NULL OR v.vendor_type = %s)
          AND (%s IS NULL OR COALESCE(s.status, 'location_unknown') = %s)
        UNION ALL
        SELECT 'food', v.id, v.name, v.vendor_type, v.verification_level,
               COALESCE(s.status, 'location_unknown'), loc.latitude, loc.longitude, loc.location_type,
               loc.label, loc.recorded_at, i.id, i.name, i.price, i.currency
        FROM menu_items i JOIN vendors v ON v.id = i.vendor_id AND v.is_active = TRUE
        LEFT JOIN vendor_status s ON s.vendor_id = v.id
        LEFT JOIN vendor_locations loc ON loc.id = (
            SELECT l.id FROM vendor_locations l WHERE l.vendor_id = v.id AND l.is_active = TRUE
              AND (l.location_type = 'fixed' OR (l.location_type = 'live'
                AND datetime(l.expires_at) > CURRENT_TIMESTAMP
                AND datetime(l.recorded_at) >= datetime('now', '-' || %s || ' minutes')))
            ORDER BY CASE WHEN l.location_type = 'live' THEN 0 ELSE 1 END, l.recorded_at DESC LIMIT 1)
        WHERE i.is_available = TRUE AND lower(i.name) LIKE %s AND (%s IS NULL OR i.price <= %s)
          AND (%s IS NULL OR v.vendor_type = %s)
          AND (%s IS NULL OR COALESCE(s.status, 'location_unknown') = %s)
        """,
        (stale_minutes, pattern, pattern, max_price, max_price, vendor_type, vendor_type,
         availability, availability, stale_minutes, pattern, max_price, max_price,
         vendor_type, vendor_type, availability, availability),
    ).fetchall()
    results = []
    for row in rows:
        item = dict(row)
        item["distance_meters"] = (
            _distance_meters(latitude, longitude, item["latitude"], item["longitude"])
            if latitude is not None and item["latitude"] is not None else None
        )
        text = item["menu_item_name"] or item["vendor_name"]
        item["rank"] = 1 if query.casefold() in text.casefold() else 0
        results.append(item)
    results.sort(key=lambda item: (-item["rank"], item["distance_meters"] is None,
                                   item["distance_meters"] or float("inf"), item["vendor_name"].casefold()))
    return results[:limit]


def get_hot_now(
    connection: Connection,
    latitude: Optional[float] = None,
    longitude: Optional[float] = None,
    radius_meters: int = 5000,
    limit: int = 20,
) -> list[dict]:
    """
    Get trending dishes from the latest snapshot.
    Uses the materialized view `latest_dish_trending` which is updated by a background worker.
    """
    from app.repositories.locations import _distance_meters

    # Build WHERE clause for location filtering
    location_where = ""
    params = []
    if latitude is not None and longitude is not None:
        # Bounding box filter (approximate, then exact distance in Python)
        lat_delta = radius_meters / 111000.0
        lon_delta = radius_meters / (111000.0 * max(0.1, abs(latitude)))
        location_where = "WHERE dts.latitude BETWEEN %s AND %s AND dts.longitude BETWEEN %s AND %s"
        params = [latitude - lat_delta, latitude + lat_delta, longitude - lon_delta, longitude + lon_delta]

    query = f"""
        SELECT
            dts.vendor_id,
            dts.menu_item_id,
            dts.vendor_name,
            dts.vendor_type,
            dts.item_name,
            dts.item_price,
            dts.item_currency,
            dts.item_is_vegetarian,
            dts.item_spice_level,
            dts.item_prep_time_minutes,
            dts.order_count_30m,
            dts.order_count_2h,
            dts.latitude,
            dts.longitude,
            dts.location_type,
            dts.location_label,
            dts.snapshot_at
        FROM latest_dish_trending dts
        {location_where}
        ORDER BY dts.order_count_30m DESC, dts.order_count_2h DESC, dts.snapshot_at DESC
        LIMIT %s
    """
    params.append(limit)
    rows = connection.execute(query, tuple(params)).fetchall()

    results = []
    for row in rows:
        item = dict(row)
        item["distance_meters"] = (
            _distance_meters(latitude, longitude, item["latitude"], item["longitude"])
            if latitude is not None and item["latitude"] is not None else None
        )
        results.append(item)

    # Sort by distance if location provided, otherwise by trending score
    if latitude is not None:
        results.sort(key=lambda x: (x["distance_meters"] is None, x["distance_meters"] or float("inf")))
    return results
