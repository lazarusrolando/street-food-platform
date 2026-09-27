import json
import uuid

from sqlite3 import Connection


def list_reports(connection: Connection, report_status: str | None, limit: int, offset: int) -> list[dict]:
    return connection.execute(
        """
        SELECT r.id, r.reporter_user_id, u.display_name AS reporter_name,
               r.target_type, r.target_id, r.reason, r.details, r.status, r.created_at, r.updated_at
        FROM reports r JOIN users u ON u.id = r.reporter_user_id
        WHERE (%s::text IS NULL OR r.status = %s)
        ORDER BY CASE r.status WHEN 'open' THEN 0 WHEN 'under_review' THEN 1 ELSE 2 END,
                 r.created_at, r.id
        LIMIT %s OFFSET %s
        """,
        (report_status, report_status, limit, offset),
    ).fetchall()


def update_report(connection: Connection, report_id: uuid.UUID, new_status: str) -> dict | None:
    return connection.execute(
        """
        UPDATE reports SET status = %s, updated_at = now() WHERE id = %s
        RETURNING id, target_type, target_id, reason, details, status, created_at, updated_at
        """,
        (new_status, report_id),
    ).fetchone()


def list_vendors(connection: Connection, query: str | None, limit: int, offset: int) -> list[dict]:
    return connection.execute(
        """
        SELECT v.id, v.name, v.slug, v.vendor_type, v.verification_level, v.is_active,
               COALESCE(s.status, 'location_unknown') AS status, v.created_at
        FROM vendors v LEFT JOIN vendor_status s ON s.vendor_id = v.id
        WHERE (%s::text IS NULL OR v.name ILIKE '%%' || %s || '%%')
        ORDER BY v.created_at DESC, v.id LIMIT %s OFFSET %s
        """,
        (query, query, limit, offset),
    ).fetchall()


def list_users(connection: Connection, query: str | None, limit: int, offset: int) -> list[dict]:
    return connection.execute(
        """
        SELECT id, email, phone_number, display_name, platform_role, is_active, created_at
        FROM users
        WHERE (%s::text IS NULL OR display_name ILIKE '%%' || %s || '%%' OR email ILIKE '%%' || %s || '%%')
        ORDER BY created_at DESC, id LIMIT %s OFFSET %s
        """,
        (query, query, query, limit, offset),
    ).fetchall()


def update_vendor_verification(
    connection: Connection,
    vendor_id: uuid.UUID,
    level: str,
    note: str | None,
    actor_id: uuid.UUID,
) -> dict | None:
    vendor = connection.execute(
        "UPDATE vendors SET verification_level = %s, updated_at = now() WHERE id = %s AND is_active = TRUE RETURNING id, name, verification_level",
        (level, vendor_id),
    ).fetchone()
    if vendor is None:
        return None
    connection.execute(
        "INSERT INTO verification_records (id, vendor_id, verification_level, note, reviewed_by_user_id) VALUES (%s, %s, %s, %s, %s)",
        (uuid.uuid4(), vendor_id, level, note, actor_id),
    )
    audit(connection, actor_id, "vendor_verification_updated", "vendor", vendor_id, {"level": level})
    return vendor


def update_review_moderation(connection: Connection, review_id: uuid.UUID, review_status: str, actor_id: uuid.UUID) -> dict | None:
    row = connection.execute(
        "UPDATE reviews SET status = %s, updated_at = now() WHERE id = %s RETURNING id, vendor_id, user_id, status",
        (review_status, review_id),
    ).fetchone()
    if row:
        audit(connection, actor_id, "review_moderated", "review", review_id, {"status": review_status})
    return row


def set_vendor_active(connection: Connection, vendor_id: uuid.UUID, is_active: bool, actor_id: uuid.UUID) -> dict | None:
    row = connection.execute(
        "UPDATE vendors SET is_active = %s, updated_at = now() WHERE id = %s RETURNING id, name, is_active",
        (is_active, vendor_id),
    ).fetchone()
    if row:
        audit(connection, actor_id, "vendor_active_updated", "vendor", vendor_id, {"is_active": is_active})
    return row


def set_user_active(connection: Connection, user_id: uuid.UUID, is_active: bool, actor_id: uuid.UUID) -> dict | None:
    row = connection.execute(
        "UPDATE users SET is_active = %s, updated_at = now() WHERE id = %s RETURNING id, display_name, email, platform_role, is_active",
        (is_active, user_id),
    ).fetchone()
    if row:
        if not is_active:
            connection.execute(
                "UPDATE refresh_tokens SET revoked_at = now() WHERE user_id = %s AND revoked_at IS NULL",
                (user_id,),
            )
        audit(connection, actor_id, "user_active_updated", "user", user_id, {"is_active": is_active})
    return row


def audit(connection: Connection, actor_id: uuid.UUID, action: str, target_type: str, target_id: uuid.UUID, details: dict) -> None:
    connection.execute(
        "INSERT INTO moderation_audit (id, actor_user_id, action, target_type, target_id, details) VALUES (%s, %s, %s, %s, %s, %s)",
        (uuid.uuid4(), actor_id, action, target_type, target_id, json.dumps(details)),
    )

