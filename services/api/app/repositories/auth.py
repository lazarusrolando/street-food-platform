import uuid
from datetime import datetime

from sqlite3 import Connection

USER_COLUMNS = "id, email, display_name, preferred_language, platform_role"


def create_user(
    connection: Connection,
    user_id: uuid.UUID,
    email: str,
    display_name: str,
    password_hash: str,
    platform_role: str = "user",
) -> dict:
    return connection.execute(
        f"""
        INSERT INTO users (id, email, display_name, password_hash, platform_role, is_active)
        VALUES (%s, %s, %s, %s, %s, TRUE)
        RETURNING {USER_COLUMNS}
        """,
        (user_id, email, display_name, password_hash, platform_role),
    ).fetchone()


def find_user_by_email(connection: Connection, email: str, *, include_password: bool = False) -> dict | None:
    security_fields = ", password_hash, is_active" if include_password else ""
    return connection.execute(
        f"SELECT {USER_COLUMNS}{security_fields} FROM users WHERE email = %s", (email,)
    ).fetchone()


def find_user_by_id(
    connection: Connection,
    user_id: uuid.UUID,
    *,
    include_active: bool = False,
    include_password: bool = False,
) -> dict | None:
    active_field = ", is_active" if include_active else ""
    password_field = ", password_hash" if include_password else ""
    return connection.execute(
        f"SELECT {USER_COLUMNS}{active_field}{password_field} FROM users WHERE id = %s", (user_id,)
    ).fetchone()


def update_user_profile(connection: Connection, user_id: uuid.UUID, fields: dict) -> dict | None:
    allowed = {"display_name", "preferred_language"}
    if not fields or not fields.keys() <= allowed:
        raise ValueError("Unsupported user profile fields")
    assignments = ", ".join(f"{field} = %s" for field in fields)
    connection.execute(
        f"UPDATE users SET {assignments}, updated_at = now() WHERE id = %s AND is_active = TRUE",
        (*fields.values(), user_id),
    )
    return find_user_by_id(connection, user_id, include_active=True)


def delete_user_account(connection: Connection, user_id: uuid.UUID) -> None:
    vendor_ids = [row["vendor_id"] for row in connection.execute(
        "SELECT vendor_id FROM vendor_users WHERE user_id = %s", (user_id,)
    ).fetchall()]
    connection.execute("DELETE FROM reviews WHERE user_id = %s", (user_id,))
    connection.execute("DELETE FROM favorites WHERE user_id = %s", (user_id,))
    connection.execute("DELETE FROM reports WHERE reporter_user_id = %s", (user_id,))
    connection.execute("DELETE FROM vendor_users WHERE user_id = %s", (user_id,))
    if vendor_ids:
        vendor_placeholders = ",".join("%s" for _ in vendor_ids)
        connection.execute(
            f"""
            UPDATE vendors SET is_active = FALSE, updated_at = CURRENT_TIMESTAMP
            WHERE id IN ({vendor_placeholders}) AND NOT EXISTS (
                SELECT 1 FROM vendor_users vu WHERE vu.vendor_id = vendors.id
            )
            """,
            tuple(vendor_ids),
        )
        connection.execute(
            f"""
            DELETE FROM vendor_locations WHERE vendor_id IN ({vendor_placeholders}) AND location_type = 'live'
              AND NOT EXISTS (SELECT 1 FROM vendors v WHERE v.id = vendor_locations.vendor_id AND v.is_active = TRUE)
            """,
            tuple(vendor_ids),
        )
    connection.execute("UPDATE refresh_tokens SET revoked_at = now() WHERE user_id = %s AND revoked_at IS NULL", (user_id,))
    connection.execute(
        """
        UPDATE users SET email = 'deleted+' || id || '@privacy.invalid',
            phone_number = NULL, password_hash = NULL, display_name = 'Deleted account',
            preferred_language = 'en', platform_role = 'user', is_active = FALSE,
            updated_at = now()
        WHERE id = %s
        """,
        (user_id,),
    )


def insert_refresh_token(
    connection: Connection,
    token_id: uuid.UUID,
    family_id: uuid.UUID,
    user_id: uuid.UUID,
    token_hash: str,
    expires_at: datetime,
) -> None:
    connection.execute(
        """
        INSERT INTO refresh_tokens (id, family_id, user_id, token_hash, expires_at)
        VALUES (%s, %s, %s, %s, %s)
        """,
        (token_id, family_id, user_id, token_hash, expires_at),
    )


def find_refresh_token_for_update(connection: Connection, token_hash: str) -> dict | None:
    return connection.execute(
        """
        SELECT id, family_id, user_id, expires_at, revoked_at
        FROM refresh_tokens WHERE token_hash = %s FOR UPDATE
        """,
        (token_hash,),
    ).fetchone()


def revoke_refresh_family(connection: Connection, family_id: uuid.UUID, now: datetime) -> None:
    connection.execute(
        "UPDATE refresh_tokens SET revoked_at = %s WHERE family_id = %s AND revoked_at IS NULL",
        (now, family_id),
    )


def revoke_refresh_token(
    connection: Connection,
    token_id: uuid.UUID,
    now: datetime,
    replaced_by_token_id: uuid.UUID | None = None,
) -> None:
    connection.execute(
        "UPDATE refresh_tokens SET revoked_at = %s, replaced_by_token_id = %s WHERE id = %s",
        (now, replaced_by_token_id, token_id),
    )


def revoke_refresh_by_hash(connection: Connection, token_hash: str, now: datetime) -> None:
    connection.execute(
        "UPDATE refresh_tokens SET revoked_at = %s WHERE token_hash = %s AND revoked_at IS NULL",
        (now, token_hash),
    )


