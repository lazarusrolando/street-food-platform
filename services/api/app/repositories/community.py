import uuid

from sqlite3 import Connection


def list_schedule(connection: Connection, vendor_id: uuid.UUID) -> list[dict]:
    return connection.execute(
        """
        SELECT s.id, s.location_id, s.day_of_week, s.start_time, s.end_time,
               s.timezone, s.valid_from, s.valid_until,
               l.latitude, l.longitude,
               l.label
        FROM vendor_schedules s
        JOIN vendor_locations l ON l.id = s.location_id
        JOIN vendors v ON v.id = s.vendor_id AND v.is_active = TRUE
        WHERE s.vendor_id = %s AND s.is_active = TRUE
        ORDER BY s.day_of_week, s.start_time, s.id
        """,
        (vendor_id,),
    ).fetchall()


def replace_schedule(connection: Connection, vendor_id: uuid.UUID, entries: list[dict]) -> list[dict]:
    connection.execute("DELETE FROM vendor_schedules WHERE vendor_id = %s", (vendor_id,))
    connection.execute(
        """
        DELETE FROM vendor_locations
        WHERE vendor_id = %s AND location_type = 'scheduled'
          AND NOT EXISTS (
              SELECT 1 FROM vendor_schedules s
              WHERE s.location_id = vendor_locations.id
          )
        """,
        (vendor_id,),
    )
    for entry in entries:
        location_id = uuid.uuid4()
        connection.execute(
            """
            INSERT INTO vendor_locations
                (id, vendor_id, location_type, latitude, longitude, label, recorded_at)
            VALUES (%s, %s, 'scheduled', %s, %s, %s, CURRENT_TIMESTAMP)
            """,
            (location_id, vendor_id, entry["latitude"], entry["longitude"], entry["label"]),
        )
        connection.execute(
            """
            INSERT INTO vendor_schedules
                (id, vendor_id, location_id, day_of_week, start_time, end_time,
                 timezone, valid_from, valid_until)
            VALUES (%s, %s, %s, %s, %s, %s, 'Asia/Kolkata', %s, %s)
            """,
            (
                uuid.uuid4(), vendor_id, location_id, entry["day_of_week"],
                entry["start_time"], entry["end_time"], entry["valid_from"], entry["valid_until"],
            ),
        )
    return list_schedule(connection, vendor_id)


def create_report(connection: Connection, report_id: uuid.UUID, user_id: uuid.UUID, fields: dict) -> dict | None:
    target_table = {"vendor": "vendors", "review": "reviews", "menu_item": "menu_items", "location": "vendor_locations"}[fields["target_type"]]
    target = connection.execute(
        f"SELECT 1 FROM {target_table} WHERE id = %s",
        (fields["target_id"],),
    ).fetchone()
    if target is None:
        return None
    return connection.execute(
        """
        INSERT INTO reports (id, reporter_user_id, target_type, target_id, reason, details)
        VALUES (%s, %s, %s, %s, %s, %s)
        RETURNING id, target_type, target_id, reason, details, status, created_at
        """,
        (report_id, user_id, fields["target_type"], fields["target_id"], fields["reason"], fields["details"]),
    ).fetchone()

