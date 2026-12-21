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


def list_admin_vendors(connection: Connection) -> list[dict]:
    return connection.execute(
        f"""
        SELECT {PROFILE_FIELDS}
        FROM vendors v
        LEFT JOIN vendor_status s ON s.vendor_id = v.id
        WHERE v.is_active = TRUE
        ORDER BY v.name, v.id
        """
    ).fetchall()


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


def delete_vendor(connection: Connection, vendor_id: uuid.UUID) -> bool:
    """Soft-delete a vendor by deactivating it and all related rows."""
    connection.execute(
        "UPDATE vendors SET is_active = FALSE, updated_at = CURRENT_TIMESTAMP WHERE id = %s",
        (vendor_id,),
    )
    return connection.execute(
        "SELECT 1 FROM vendors WHERE id = %s AND is_active = FALSE", (vendor_id,)
    ).fetchone() is not None


# Vendor User (Account) Management
def add_vendor_user(
    connection: Connection,
    vendor_id: uuid.UUID,
    user_id: uuid.UUID,
    role: str = "staff",
) -> dict | None:
    """Add a user to a vendor's team."""
    # Check if vendor exists and is active
    vendor = connection.execute(
        "SELECT id FROM vendors WHERE id = %s AND is_active = TRUE",
        (vendor_id,),
    ).fetchone()
    if not vendor:
        return None

    # Check if user exists and is active
    user = connection.execute(
        "SELECT id, display_name, email FROM users WHERE id = %s AND is_active = TRUE",
        (user_id,),
    ).fetchone()
    if not user:
        return None

    # Check if already a member
    existing = connection.execute(
        "SELECT 1 FROM vendor_users WHERE vendor_id = %s AND user_id = %s",
        (vendor_id, user_id),
    ).fetchone()
    if existing:
        return None

    connection.execute(
        "INSERT INTO vendor_users (vendor_id, user_id, role) VALUES (%s, %s, %s)",
        (vendor_id, user_id, role),
    )
    return get_vendor_user(connection, vendor_id, user_id)


def get_vendor_user(
    connection: Connection,
    vendor_id: uuid.UUID,
    user_id: uuid.UUID,
) -> dict | None:
    """Get a specific vendor user membership."""
    return connection.execute(
        """
        SELECT vu.vendor_id, vu.user_id, vu.role, u.display_name, u.email, vu.created_at
        FROM vendor_users vu
        JOIN users u ON u.id = vu.user_id AND u.is_active = TRUE
        WHERE vu.vendor_id = %s AND vu.user_id = %s
        """,
        (vendor_id, user_id),
    ).fetchone()


def list_vendor_users(
    connection: Connection,
    vendor_id: uuid.UUID,
) -> list[dict]:
    """List all users with access to a vendor."""
    return connection.execute(
        """
        SELECT vu.vendor_id, vu.user_id, vu.role, u.display_name, u.email, vu.created_at
        FROM vendor_users vu
        JOIN users u ON u.id = vu.user_id AND u.is_active = TRUE
        WHERE vu.vendor_id = %s
        ORDER BY
            CASE vu.role
                WHEN 'owner' THEN 0
                WHEN 'manager' THEN 1
                WHEN 'staff' THEN 2
                ELSE 3
            END,
            vu.created_at
        """,
        (vendor_id,),
    ).fetchall()


def update_vendor_user_role(
    connection: Connection,
    vendor_id: uuid.UUID,
    user_id: uuid.UUID,
    role: str,
) -> dict | None:
    """Update a vendor user's role."""
    # Cannot change owner role
    existing = connection.execute(
        "SELECT role FROM vendor_users WHERE vendor_id = %s AND user_id = %s",
        (vendor_id, user_id),
    ).fetchone()
    if not existing:
        return None
    if existing["role"] == "owner":
        return None  # Cannot demote owner

    connection.execute(
        "UPDATE vendor_users SET role = %s WHERE vendor_id = %s AND user_id = %s",
        (role, vendor_id, user_id),
    )
    return get_vendor_user(connection, vendor_id, user_id)


def remove_vendor_user(
    connection: Connection,
    vendor_id: uuid.UUID,
    user_id: uuid.UUID,
) -> bool:
    """Remove a user from a vendor's team. Cannot remove owner."""
    # Cannot remove owner
    existing = connection.execute(
        "SELECT role FROM vendor_users WHERE vendor_id = %s AND user_id = %s",
        (vendor_id, user_id),
    ).fetchone()
    if not existing:
        return False
    if existing["role"] == "owner":
        return False  # Cannot remove owner

    connection.execute(
        "DELETE FROM vendor_users WHERE vendor_id = %s AND user_id = %s",
        (vendor_id, user_id),
    )
    return True
