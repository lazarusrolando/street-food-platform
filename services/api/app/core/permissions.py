import uuid

from fastapi import HTTPException, status
from sqlite3 import Connection

from app.repositories.vendors import user_can_manage_vendor


def require_vendor_manager(connection: Connection, vendor_id: uuid.UUID, user: dict) -> None:
    if user["platform_role"] == "admin":
        vendor = connection.execute(
            "SELECT 1 FROM vendors WHERE id = %s AND is_active = TRUE", (vendor_id,)
        ).fetchone()
        if vendor is not None:
            return
    elif user_can_manage_vendor(connection, vendor_id, user["id"]):
        return
    raise HTTPException(
        status_code=status.HTTP_404_NOT_FOUND,
        detail={"code": "VENDOR_NOT_FOUND", "message": "Vendor not found"},
    )

