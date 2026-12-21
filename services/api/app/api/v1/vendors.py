import re
import uuid
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, Request, status
from sqlite3 import Connection, IntegrityError

from app.api.v1.auth import get_current_user
from pydantic import BaseModel, ConfigDict, Field

from app.core.config import settings
from app.core.database import get_db
from app.core.google_places import google_shop_places
from app.core.permissions import require_platform_admin, require_vendor_manager
from app.core.rate_limit import enforce_rate_limit
from app.repositories import vendors as vendor_repository
from app.schemas.orders import VendorOrderingSettingsResponse, VendorOrderingSettingsUpdate
from app.schemas.vendors import (
    VendorCreate,
    VendorResponse,
    VendorUpdate,
    VendorUserCreate,
    VendorUserListResponse,
    VendorUserResponse,
    VendorUserUpdate,
)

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
    require_vendor_manager(db, vendor_id, user)


@router.get("/mine", response_model=list[VendorResponse])
def my_vendors(
    db: Connection = Depends(get_db),
    current_user: dict = Depends(get_current_user),
) -> list[VendorResponse]:
    require_platform_admin(current_user)
    rows = vendor_repository.list_admin_vendors(db)
    return [VendorResponse.model_validate(row) for row in rows]


@router.get("/driver-shops")
def driver_shops(
    db: Connection = Depends(get_db),
    current_user: dict = Depends(get_current_user),
) -> list[dict]:
    return [{"id": row["id"], "name": row["name"]}
            for row in vendor_repository.list_user_vendors(db, current_user["id"])]


@router.post("", response_model=VendorResponse, status_code=status.HTTP_201_CREATED)
def create_vendor(
    payload: VendorCreate,
    request: Request,
    db: Connection = Depends(get_db),
    current_user: dict = Depends(get_current_user),
) -> VendorResponse:
    require_platform_admin(current_user)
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



class ShopPlaceSearch(BaseModel):
    query: str = Field(min_length=3, max_length=160)
    language: Literal["en", "ta", "hi", "te", "ml", "kn", "bn", "mr", "gu"] = "en"
    model_config = ConfigDict(str_strip_whitespace=True, extra="forbid")


@router.post("/place-search")
def shop_place_search(
    payload: ShopPlaceSearch,
    request: Request,
    current_user: dict = Depends(get_current_user),
) -> dict:
    require_platform_admin(current_user)
    key = settings.google_routes_api_key
    if not key or not key.get_secret_value():
        raise HTTPException(503, "Shop address search is not configured.")
    enforce_rate_limit(request, f"shop-place-search:{current_user['id']}", limit=8, window_seconds=60)
    return {"places": google_shop_places(key.get_secret_value(), payload.query, payload.language)}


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


@router.delete("/{vendor_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_vendor_endpoint(
    vendor_id: uuid.UUID,
    db: Connection = Depends(get_db),
    current_user: dict = Depends(get_current_user),
):
    _require_vendor_access(db, vendor_id, current_user)
    if not vendor_repository.delete_vendor(db, vendor_id):
        raise _not_found()


# Vendor User (Account) Management Endpoints
@router.get("/{vendor_id}/users", response_model=list[VendorUserListResponse])
def list_vendor_users(
    vendor_id: uuid.UUID,
    db: Connection = Depends(get_db),
    current_user: dict = Depends(get_current_user),
) -> list[VendorUserListResponse]:
    _require_vendor_access(db, vendor_id, current_user)
    rows = vendor_repository.list_vendor_users(db, vendor_id)
    return [VendorUserListResponse.model_validate(row) for row in rows]


@router.post(
    "/{vendor_id}/users",
    response_model=VendorUserResponse,
    status_code=status.HTTP_201_CREATED,
)
def add_vendor_user(
    vendor_id: uuid.UUID,
    payload: VendorUserCreate,
    db: Connection = Depends(get_db),
    current_user: dict = Depends(get_current_user),
) -> VendorUserResponse:
    _require_vendor_access(db, vendor_id, current_user)
    row = vendor_repository.add_vendor_user(db, vendor_id, payload.user_id, payload.role)
    if row is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail={"code": "NOT_FOUND", "message": "Vendor or user not found, or user already a member"},
        )
    return VendorUserResponse.model_validate(row)


@router.patch("/{vendor_id}/users/{user_id}", response_model=VendorUserResponse)
def update_vendor_user(
    vendor_id: uuid.UUID,
    user_id: uuid.UUID,
    payload: VendorUserUpdate,
    db: Connection = Depends(get_db),
    current_user: dict = Depends(get_current_user),
) -> VendorUserResponse:
    _require_vendor_access(db, vendor_id, current_user)
    row = vendor_repository.update_vendor_user_role(db, vendor_id, user_id, payload.role)
    if row is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail={"code": "NOT_FOUND", "message": "Vendor user not found or cannot change owner role"},
        )
    return VendorUserResponse.model_validate(row)


@router.delete("/{vendor_id}/users/{user_id}", status_code=status.HTTP_204_NO_CONTENT)
def remove_vendor_user(
    vendor_id: uuid.UUID,
    user_id: uuid.UUID,
    db: Connection = Depends(get_db),
    current_user: dict = Depends(get_current_user),
):
    _require_vendor_access(db, vendor_id, current_user)
    if not vendor_repository.remove_vendor_user(db, vendor_id, user_id):
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail={"code": "NOT_FOUND", "message": "Vendor user not found or cannot remove owner"},
        )

