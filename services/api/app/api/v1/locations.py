import uuid

from fastapi import APIRouter, Depends, HTTPException, Query, Request, Response, status
from sqlite3 import Connection

from app.api.v1.auth import get_current_user
from app.core.config import settings
from app.core.database import get_db
from app.core.notification_queue import enqueue_notifications
from app.core.permissions import require_vendor_manager
from app.core.rate_limit import enforce_rate_limit
from app.repositories import locations as location_repository
from app.repositories import notifications as notification_repository
from app.schemas.locations import (
    LocationResponse,
    LocationUpdate,
    NearbyVendor,
    VendorAvailabilityUpdate,
)

router = APIRouter(prefix="/vendors", tags=["locations"])


@router.get("/nearby", response_model=list[NearbyVendor])
def nearby_vendors(
    request: Request,
    latitude: float = Query(ge=-90, le=90),
    longitude: float = Query(ge=-180, le=180),
    radius_meters: int = Query(default=2000, ge=100, le=10_000),
    limit: int = Query(default=50, ge=1, le=100),
    db: Connection = Depends(get_db),
) -> list[NearbyVendor]:
    enforce_rate_limit(request, "nearby-search", limit=60, window_seconds=60)
    rows = location_repository.nearby_vendors(
        db,
        latitude,
        longitude,
        radius_meters,
        settings.location_stale_after_minutes,
        limit,
    )
    return [NearbyVendor.model_validate(row) for row in rows]


def _save_location(
    vendor_id: uuid.UUID,
    payload: LocationUpdate,
    location_type: str,
    db: Connection,
) -> LocationResponse:
    row = location_repository.set_location(
        db,
        vendor_id,
        location_type,
        payload.latitude,
        payload.longitude,
        payload.accuracy_m,
        payload.label,
        settings.location_stale_after_minutes,
    )
    freshness = "live" if location_type == "live" else "fixed"
    return LocationResponse.model_validate({**row, "freshness": freshness})


@router.post("/{vendor_id}/location/live", response_model=LocationResponse)
def start_live_location(
    vendor_id: uuid.UUID,
    payload: LocationUpdate,
    request: Request,
    db: Connection = Depends(get_db),
    current_user: dict = Depends(get_current_user),
) -> LocationResponse:
    require_vendor_manager(db, vendor_id, current_user)
    enforce_rate_limit(
        request, f"location-update:{vendor_id}", limit=20, window_seconds=3600
    )
    with db.transaction():
        return _save_location(vendor_id, payload, "live", db)


@router.put("/{vendor_id}/location/fixed", response_model=LocationResponse)
def set_fixed_location(
    vendor_id: uuid.UUID,
    payload: LocationUpdate,
    db: Connection = Depends(get_db),
    current_user: dict = Depends(get_current_user),
) -> LocationResponse:
    require_vendor_manager(db, vendor_id, current_user)
    with db.transaction():
        return _save_location(vendor_id, payload, "fixed", db)


@router.delete("/{vendor_id}/location/live", status_code=status.HTTP_204_NO_CONTENT)
def stop_live_location(
    vendor_id: uuid.UUID,
    db: Connection = Depends(get_db),
    current_user: dict = Depends(get_current_user),
) -> Response:
    require_vendor_manager(db, vendor_id, current_user)
    with db.transaction():
        location_repository.stop_live_location(db, vendor_id)
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.get("/{vendor_id}/location", response_model=LocationResponse)
def get_vendor_location(
    vendor_id: uuid.UUID,
    db: Connection = Depends(get_db),
) -> LocationResponse:
    row = location_repository.get_latest_location(
        db, vendor_id, settings.location_stale_after_minutes
    )
    if row is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail={"code": "LOCATION_NOT_FOUND", "message": "No vendor location is available"},
        )
    return LocationResponse.model_validate(row)


@router.patch("/{vendor_id}/status")
def update_vendor_status(
    vendor_id: uuid.UUID,
    payload: VendorAvailabilityUpdate,
    db: Connection = Depends(get_db),
    current_user: dict = Depends(get_current_user),
) -> dict:
    require_vendor_manager(db, vendor_id, current_user)
    notification_ids: list[uuid.UUID] = []
    with db.transaction():
        previous = db.execute(
            "SELECT status FROM vendor_status WHERE vendor_id = %s FOR UPDATE", (vendor_id,)
        ).fetchone()
        row = location_repository.set_vendor_status(
            db, vendor_id, current_user["id"], payload.status, payload.note
        )
        if payload.status == "open" and (previous is None or previous["status"] != "open"):
            notification_ids = notification_repository.add_favorite_open_notifications(db, vendor_id)
    enqueue_notifications(notification_ids)
    return row

