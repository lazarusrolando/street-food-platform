import uuid

from fastapi import HTTPException, status
from sqlite3 import Connection

def require_platform_admin(user: dict) -> None:
    if user["platform_role"] != "admin":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail={"code": "ADMIN_REQUIRED", "message": "Vendor management requires a platform administrator."},
        )


def require_vendor_manager(connection: Connection, vendor_id: uuid.UUID, user: dict) -> None:
    """Guard the administrative shop operations; courier routes use separate membership checks."""
    require_platform_admin(user)
    vendor = connection.execute(
        "SELECT 1 FROM vendors WHERE id = %s AND is_active = TRUE", (vendor_id,)
    ).fetchone()
    if vendor is not None:
        return
    raise HTTPException(
        status_code=status.HTTP_404_NOT_FOUND,
        detail={"code": "VENDOR_NOT_FOUND", "message": "Vendor not found"},
    )

