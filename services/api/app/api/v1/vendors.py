import re
import uuid

from fastapi import APIRouter, Depends, HTTPException, Request, status
from sqlite3 import Connection, IntegrityError

from app.api.v1.auth import get_current_user
from app.core.database import get_db
from app.core.rate_limit import enforce_rate_limit
from app.repositories import vendors as vendor_repository
from app.schemas.orders import VendorOrderingSettingsResponse, VendorOrderingSettingsUpdate
from app.schemas.vendors import VendorCreate, VendorResponse, VendorUpdate

router = APIRouter(prefix="/vendors", tags=["vendors"])


def _slug_base(name: str) -> str:
    slug = re.sub(r"[^a-z0-9]+", "-", name.casefold()).strip("-")
    return slug[:160] or "vendor"


def _not_found() -> HTTPException:
    return HTTPException(
        status_code=status.HTTP_404_NOT_FOUND,
        detail={"code": "VENDOR_NOT_FOUND", "message": "Vendor not found"},
    )


def _require_vendor_access(db: Connection, vendor_id: uuid.UUID, user: dict) -> None:
    if user["platform_role"] == "admin":
        return
    if not vendor_repository.user_can_manage_vendor(db, vendor_id, user["id"]):
        raise _not_found()


@router.get("/mine", response_model=list[VendorResponse])
def my_vendors(
    db: Connection = Depends(get_db),
    current_user: dict = Depends(get_current_user),
) -> list[VendorResponse]:
    rows = vendor_repository.list_user_vendors(db, current_user["id"])
    return [VendorResponse.model_validate(row) for row in rows]


@router.post("", response_model=VendorResponse, status_code=status.HTTP_201_CREATED)
def create_vendor(
    payload: VendorCreate,
    request: Request,
    db: Connection = Depends(get_db),
    current_user: dict = Depends(get_current_user),
) -> VendorResponse:
    enforce_rate_limit(request, f"vendor-create:{current_user['id']}", limit=3, window_seconds=3600)
    vendor_id = uuid.uuid4()
    slug = f"{_slug_base(payload.name)}-{vendor_id.hex[:8]}"
    try:
        with db.transaction():
            row = vendor_repository.create_vendor(
                db,
                vendor_id,
                current_user["id"],
                payload.name,
                slug,
                payload.vendor_type,
                payload.description,
            )
    except IntegrityError as exc:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail={"code": "VENDOR_CONFLICT", "message": "Could not create vendor profile"},
        ) from exc
    return VendorResponse.model_validate(row)


@router.get("/{vendor_id}", response_model=VendorResponse)
def get_vendor(
    vendor_id: uuid.UUID,
    db: Connection = Depends(get_db),
) -> VendorResponse:
    row = vendor_repository.get_vendor(db, vendor_id)
    if row is None:
        raise _not_found()
    return VendorResponse.model_validate(row)


@router.patch("/{vendor_id}", response_model=VendorResponse)
def update_vendor(
    vendor_id: uuid.UUID,
    payload: VendorUpdate,
    db: Connection = Depends(get_db),
    current_user: dict = Depends(get_current_user),
) -> VendorResponse:
    _require_vendor_access(db, vendor_id, current_user)
    fields = payload.model_dump(exclude_unset=True)
    try:
        with db.transaction():
            row = vendor_repository.update_vendor(db, vendor_id, fields)
    except IntegrityError as exc:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail={"code": "VENDOR_CONFLICT", "message": "Could not update vendor profile"},
        ) from exc
    if row is None:
        raise _not_found()
    return VendorResponse.model_validate(row)


@router.patch("/{vendor_id}/ordering-settings", response_model=VendorOrderingSettingsResponse)
def update_ordering_settings(
    vendor_id: uuid.UUID,
    payload: VendorOrderingSettingsUpdate,
    db: Connection = Depends(get_db),
    current_user: dict = Depends(get_current_user),
) -> VendorOrderingSettingsResponse:
    _require_vendor_access(db, vendor_id, current_user)
    row = vendor_repository.update_delivery_settings(db, vendor_id, payload.model_dump())
    if row is None:
        raise _not_found()
    return VendorOrderingSettingsResponse.model_validate(row)

