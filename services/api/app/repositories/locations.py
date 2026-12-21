import math
import uuid

from sqlite3 import Connection


def set_location(connection: Connection, vendor_id: uuid.UUID, location_type: str, latitude: float,
                 longitude: float, accuracy_m: int | None, label: str | None,
                 live_expiry_minutes: int) -> dict:
    if location_type not in {"fixed", "live"}:
        raise ValueError("Unsupported vendor location type")
    expiry = "datetime('now', '+' || ? || ' minutes')" if location_type == "live" else "NULL"
    parameters: tuple = (uuid.uuid4(), vendor_id, location_type, latitude, longitude,
                         accuracy_m, label)
    if location_type == "live":
        parameters += (live_expiry_minutes,)
    return connection.execute(
        f"""
        INSERT INTO vendor_locations
            (id, vendor_id, location_type, latitude, longitude, accuracy_m, label,
             is_active, recorded_at, expires_at)
        VALUES (%s, %s, %s, %s, %s, %s, %s, TRUE, CURRENT_TIMESTAMP, {expiry})
        ON CONFLICT (vendor_id) WHERE location_type = '{location_type}'
        DO UPDATE SET latitude = excluded.latitude, longitude = excluded.longitude,
            accuracy_m = excluded.accuracy_m, label = excluded.label, is_active = TRUE,
            recorded_at = CURRENT_TIMESTAMP, expires_at = excluded.expires_at
        RETURNING latitude, longitude, location_type, accuracy_m, label, recorded_at, expires_at
        """,
        parameters,
    ).fetchone()


def stop_live_location(connection: Connection, vendor_id: uuid.UUID) -> bool:
    return connection.execute(
        "DELETE FROM vendor_locations WHERE vendor_id = %s AND location_type = 'live' RETURNING id",
        (vendor_id,),
    ).fetchone() is not None


def get_latest_location(connection: Connection, vendor_id: uuid.UUID, stale_minutes: int) -> dict | None:
    return connection.execute(
        """
        SELECT vl.latitude, vl.longitude, vl.location_type, vl.accuracy_m, vl.label,
               vl.recorded_at, vl.expires_at,
               CASE WHEN vl.is_active = FALSE THEN 'stale'
                      WHEN vl.location_type = 'fixed' THEN 'fixed'
                    WHEN vl.location_type = 'scheduled' THEN 'scheduled'
                    WHEN datetime(vl.expires_at) IS NULL OR datetime(vl.expires_at) <= CURRENT_TIMESTAMP
                      OR datetime(vl.recorded_at) IS NULL OR datetime(vl.recorded_at) < datetime('now', '-' || %s || ' minutes')
                    THEN 'stale' ELSE 'live' END AS freshness
        FROM vendor_locations vl JOIN vendors v ON v.id = vl.vendor_id AND v.is_active = TRUE
        WHERE vl.vendor_id = %s
        ORDER BY CASE WHEN vl.location_type = 'live' AND vl.is_active = TRUE
                          AND datetime(vl.expires_at) > CURRENT_TIMESTAMP
                          AND datetime(vl.recorded_at) >= datetime('now', '-' || %s || ' minutes')
                      THEN 0 WHEN vl.location_type = 'fixed' AND vl.is_active = TRUE THEN 1 WHEN vl.is_active = TRUE THEN 2 ELSE 3 END,
                 vl.recorded_at DESC LIMIT 1
        """,
        (stale_minutes, vendor_id, stale_minutes),
    ).fetchone()


def set_vendor_status(connection: Connection, vendor_id: uuid.UUID, user_id: uuid.UUID,
                      status: str, note: str | None) -> dict:
    return connection.execute(
        """
        INSERT INTO vendor_status (vendor_id, status, note, updated_by_user_id, updated_at)
        VALUES (%s, %s, %s, %s, CURRENT_TIMESTAMP)
        ON CONFLICT (vendor_id) DO UPDATE SET status = excluded.status, note = excluded.note,
            updated_by_user_id = excluded.updated_by_user_id, updated_at = CURRENT_TIMESTAMP
        RETURNING status, note, updated_at
        """,
        (vendor_id, status, note, user_id),
    ).fetchone()


def _distance_meters(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    radius = 6_371_000
    p1, p2 = math.radians(lat1), math.radians(lat2)
    dp = math.radians(lat2 - lat1)
    dl = math.radians(lon2 - lon1)
    a = math.sin(dp / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
    a = min(1.0, max(0.0, a))
    return radius * 2 * math.atan2(math.sqrt(a), math.sqrt(1 - a))


def nearby_vendors(connection: Connection, latitude: float, longitude: float, radius_meters: int,
                   stale_minutes: int, limit: int) -> list[dict]:
    lat_delta = radius_meters / 110_000
    lon_delta = radius_meters / max(1, 111_000 * math.cos(math.radians(latitude)))
    rows = connection.execute(
        """
        SELECT v.id, v.name, v.slug, v.vendor_type, v.verification_level,
               COALESCE(vs.status, 'location_unknown') AS status,
               vl.latitude, vl.longitude, vl.location_type, vl.accuracy_m,
               vl.label AS location_label,
               vl.recorded_at AS location_updated_at
        FROM vendors v JOIN vendor_locations vl ON vl.vendor_id = v.id AND vl.is_active = TRUE
        LEFT JOIN vendor_status vs ON vs.vendor_id = v.id
        WHERE v.is_active = TRUE
          AND (vl.location_type IN ('fixed', 'scheduled') OR
              (vl.location_type = 'live' AND datetime(vl.expires_at) > CURRENT_TIMESTAMP
               AND datetime(vl.recorded_at) >= datetime('now', '-' || %s || ' minutes')))
          AND vl.latitude BETWEEN %s AND %s AND vl.longitude BETWEEN %s AND %s
        ORDER BY CASE WHEN vl.location_type = 'live' THEN 0 ELSE 1 END, vl.recorded_at DESC
        """,
        (stale_minutes, latitude - lat_delta, latitude + lat_delta,
         longitude - lon_delta, longitude + lon_delta),
    ).fetchall()
    nearest: dict[str, dict] = {}
    for row in rows:
        distance = _distance_meters(latitude, longitude, row["latitude"], row["longitude"])
        if distance > radius_meters:
            continue
        vendor_id = row["id"]
        if vendor_id in nearest:
            continue
        nearest[vendor_id] = {**dict(row), "distance_meters": distance,
                              "location_freshness": row["location_type"]}
    return sorted(nearest.values(), key=lambda item: (item["distance_meters"], item["id"]))[:limit]
