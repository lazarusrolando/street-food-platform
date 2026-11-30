import uuid

from sqlite3 import Connection

PROFILE_FIELDS = """
    v.id, v.name, v.slug, v.vendor_type, v.description,
    v.verification_level, v.currency,
    v.delivery_enabled, v.delivery_fee, v.delivery_radius_m,
    COALESCE(s.status, 'location_unknown') AS status,
    s.updated_at AS status_updated_at, v.created_at, v.updated_at
"""


def create_vendor(
    connection: Connection,
    vendor_id: uuid.UUID,
    user_id: uuid.UUID,
    name: str,
    slug: str,
    vendor_type: str,
    description: str | None,
) -> dict:
    connection.execute(
        """
        INSERT INTO vendors (id, name, slug, vendor_type, description)
        VALUES (%s, %s, %s, %s, %s)
        """,
        (vendor_id, name, slug, vendor_type, description),
    )
    connection.execute(
        "INSERT INTO vendor_users (vendor_id, user_id, role) VALUES (%s, %s, 'owner')",
        (vendor_id, user_id),
    )
    connection.execute(
        "INSERT INTO vendor_status (vendor_id, status) VALUES (%s, 'location_unknown')",
        (vendor_id,),
    )
    return get_vendor(connection, vendor_id)


def get_vendor(connection: Connection, vendor_id: uuid.UUID) -> dict | None:
    return connection.execute(
        f"""
        SELECT {PROFILE_FIELDS}
        FROM vendors v
        LEFT JOIN vendor_status s ON s.vendor_id = v.id
        WHERE v.id = %s AND v.is_active = TRUE
        """,
        (vendor_id,),
    ).fetchone()


def list_user_vendors(connection: Connection, user_id: uuid.UUID) -> list[dict]:
    return connection.execute(
        f"""
        SELECT {PROFILE_FIELDS}, vu.role AS membership_role
        FROM vendor_users vu
        JOIN vendors v ON v.id = vu.vendor_id
        LEFT JOIN vendor_status s ON s.vendor_id = v.id
        WHERE vu.user_id = %s AND v.is_active = TRUE
        ORDER BY v.name, v.id
        """,
        (user_id,),
    ).fetchall()


def user_can_manage_vendor(connection: Connection, vendor_id: uuid.UUID, user_id: uuid.UUID) -> bool:
    membership = connection.execute(
        """
        SELECT 1 FROM vendor_users
        WHERE vendor_id = %s AND user_id = %s AND role IN ('owner', 'manager')
        """,
        (vendor_id, user_id),
    ).fetchone()
    return membership is not None


def update_vendor(
    connection: Connection,
    vendor_id: uuid.UUID,
    fields: dict[str, object],
) -> dict | None:
    allowed_columns = {"name", "vendor_type", "description"}
    if not fields or not fields.keys() <= allowed_columns:
        raise ValueError("Unsupported vendor update fields")
    assignments = ", ".join(f"{column} = %s" for column in fields)
    values = tuple(fields.values()) + (vendor_id,)
    connection.execute(
        f"UPDATE vendors SET {assignments}, updated_at = now() WHERE id = %s AND is_active = TRUE",
        values,
    )
    return get_vendor(connection, vendor_id)

def update_delivery_settings(db, vendor_id, fields):
    """Update vendor ordering options using parameterized SQL."""
    return db.execute(
        """
        UPDATE vendors
        SET delivery_enabled = %s,
            delivery_fee = %s,
            delivery_radius_m = %s,
            updated_at = CURRENT_TIMESTAMP
        WHERE id = %s
        RETURNING *
        """,
        (
            fields["delivery_enabled"],
            fields["delivery_fee"],
            fields["delivery_radius_m"],
            vendor_id,
        ),
    ).fetchone()
