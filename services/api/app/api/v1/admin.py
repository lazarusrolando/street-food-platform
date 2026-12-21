import uuid

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlite3 import Connection

from app.api.v1.auth import get_current_user
from app.core.database import get_db
from app.repositories import admin as repository
from app.schemas.community import AccountStatusUpdate, ReportStatusUpdate, ReviewModerationUpdate, VerificationUpdate

router = APIRouter(prefix="/admin", tags=["admin"])


def _require_moderator(user: dict) -> None:
    if user["platform_role"] not in {"moderator", "admin"}:
        raise HTTPException(status_code=403, detail={"code": "FORBIDDEN", "message": "Moderator access required"})


def _require_admin(user: dict) -> None:
    if user["platform_role"] != "admin":
        raise HTTPException(status_code=403, detail={"code": "FORBIDDEN", "message": "Administrator access required"})


@router.get("/reports")
def list_reports(
    report_status: str | None = Query(default=None, alias="status", pattern="^(open|under_review|resolved|rejected)$"),
    limit: int = Query(default=50, ge=1, le=100),
    offset: int = Query(default=0, ge=0, le=1_000_000),
    db: Connection = Depends(get_db),
    user: dict = Depends(get_current_user),
) -> list[dict]:
    _require_moderator(user)
    return repository.list_reports(db, report_status, limit, offset)


@router.patch("/reports/{report_id}")
def update_report(
    report_id: uuid.UUID,
    payload: ReportStatusUpdate,
    db: Connection = Depends(get_db),
    user: dict = Depends(get_current_user),
) -> dict:
    _require_moderator(user)
    with db.transaction():
        row = repository.update_report(db, report_id, payload.status)
        if row:
            repository.audit(db, user["id"], "report_status_updated", "report", report_id, {"status": payload.status})
    if row is None:
        raise HTTPException(status_code=404, detail={"code": "REPORT_NOT_FOUND", "message": "Report not found"})
    return row


@router.get("/vendors")
def list_vendors(
    q: str | None = Query(default=None, max_length=120),
    limit: int = Query(default=50, ge=1, le=100),
    offset: int = Query(default=0, ge=0, le=1_000_000),
    db: Connection = Depends(get_db),
    user: dict = Depends(get_current_user),
) -> list[dict]:
    _require_moderator(user)
    return repository.list_vendors(db, q.strip() if q else None, limit, offset)


@router.get("/users")
def list_users(
    q: str | None = Query(default=None, max_length=120),
    limit: int = Query(default=50, ge=1, le=100),
    offset: int = Query(default=0, ge=0, le=1_000_000),
    db: Connection = Depends(get_db),
    user: dict = Depends(get_current_user),
) -> list[dict]:
    _require_admin(user)
    return repository.list_users(db, q.strip() if q else None, limit, offset)


@router.patch("/vendors/{vendor_id}/verification")
def update_verification(
    vendor_id: uuid.UUID,
    payload: VerificationUpdate,
    db: Connection = Depends(get_db),
    user: dict = Depends(get_current_user),
) -> dict:
    _require_moderator(user)
    with db.transaction():
        row = repository.update_vendor_verification(db, vendor_id, payload.verification_level, payload.note, user["id"])
    if row is None:
        raise HTTPException(status_code=404, detail={"code": "VENDOR_NOT_FOUND", "message": "Vendor not found"})
    return row


@router.patch("/vendors/{vendor_id}/active")
def update_vendor_active(
    vendor_id: uuid.UUID,
    is_active: bool,
    db: Connection = Depends(get_db),
    user: dict = Depends(get_current_user),
) -> dict:
    _require_admin(user)
    with db.transaction():
        row = repository.set_vendor_active(db, vendor_id, is_active, user["id"])
    if row is None:
        raise HTTPException(status_code=404, detail={"code": "VENDOR_NOT_FOUND", "message": "Vendor not found"})
    return row


@router.patch("/users/{user_id}/active")
def update_user_active(
    user_id: uuid.UUID,
    payload: AccountStatusUpdate,
    db: Connection = Depends(get_db),
    user: dict = Depends(get_current_user),
) -> dict:
    _require_admin(user)
    if str(user_id) == str(user["id"]) and not payload.is_active:
        raise HTTPException(status_code=409, detail={"code": "CANNOT_DISABLE_SELF", "message": "You cannot disable the account you are using"})
    with db.transaction():
        row = repository.set_user_active(db, user_id, payload.is_active, user["id"])
    if row is None:
        raise HTTPException(status_code=404, detail={"code": "USER_NOT_FOUND", "message": "User not found"})
    return row


@router.patch("/reviews/{review_id}")
def moderate_review(
    review_id: uuid.UUID,
    payload: ReviewModerationUpdate,
    db: Connection = Depends(get_db),
    user: dict = Depends(get_current_user),
) -> dict:
    _require_moderator(user)
    with db.transaction():
        row = repository.update_review_moderation(db, review_id, payload.status, user["id"])
    if row is None:
        raise HTTPException(status_code=404, detail={"code": "REVIEW_NOT_FOUND", "message": "Review not found"})
    return row

