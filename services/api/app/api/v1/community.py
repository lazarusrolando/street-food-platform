import uuid

from fastapi import APIRouter, Depends, HTTPException, Request, status
from sqlite3 import Connection

from app.api.v1.auth import get_current_user
from app.core.database import get_db
from app.core.permissions import require_vendor_manager
from app.core.rate_limit import enforce_rate_limit
from app.repositories import community as repository
from app.schemas.community import ReportCreate, ScheduleResponse, ScheduleUpdate

router = APIRouter(tags=["community"])


def _not_found() -> HTTPException:
    return HTTPException(status_code=404, detail={"code": "VENDOR_NOT_FOUND", "message": "Vendor not found"})


@router.get("/vendors/{vendor_id}/schedule", response_model=list[ScheduleResponse])
def get_schedule(vendor_id: uuid.UUID, db: Connection = Depends(get_db)) -> list[ScheduleResponse]:
    if db.execute("SELECT 1 FROM vendors WHERE id = %s AND is_active = TRUE", (vendor_id,)).fetchone() is None:
        raise _not_found()
    return [ScheduleResponse.model_validate(row) for row in repository.list_schedule(db, vendor_id)]


@router.put("/vendors/{vendor_id}/schedule", response_model=list[ScheduleResponse])
def replace_schedule(
    vendor_id: uuid.UUID,
    payload: ScheduleUpdate,
    db: Connection = Depends(get_db),
    current_user: dict = Depends(get_current_user),
) -> list[ScheduleResponse]:
    require_vendor_manager(db, vendor_id, current_user)
    entries = [entry.model_dump() for entry in payload.entries]
    with db.transaction():
        rows = repository.replace_schedule(db, vendor_id, entries)
    return [ScheduleResponse.model_validate(row) for row in rows]


@router.post("/reports", status_code=status.HTTP_201_CREATED)
def create_report(
    payload: ReportCreate,
    request: Request,
    db: Connection = Depends(get_db),
    current_user: dict = Depends(get_current_user),
) -> dict:
    enforce_rate_limit(request, f"report:{current_user['id']}", limit=10, window_seconds=3600)
    with db.transaction():
        row = repository.create_report(db, uuid.uuid4(), current_user["id"], payload.model_dump())
    if row is None:
        raise HTTPException(status_code=404, detail={"code": "REPORT_TARGET_NOT_FOUND", "message": "The reported item could not be found"})
    return row

