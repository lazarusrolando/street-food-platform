import uuid
from decimal import Decimal

from fastapi import APIRouter, Depends, HTTPException, Query, Request, Response, status
from sqlite3 import Connection

from app.api.v1.auth import get_current_user
from app.core.config import settings
from app.core.database import get_db
from app.core.permissions import require_vendor_manager
from app.core.rate_limit import enforce_rate_limit
from app.repositories import discovery as repository
from app.repositories.food_trail import make_trail
from app.schemas.discovery import (
    FavoriteResponse,
    MenuCategoryCreate,
    MenuItemCreate,
    MenuItemResponse,
    MenuItemUpdate,
    ReviewCreate,
    ReviewResponse,
    SearchResult,
    TrendingDishResponse,
    VendorRatingResponse,
)
from app.schemas.locations import VendorAvailability
from app.schemas.vendors import VendorType

router = APIRouter(prefix="/discovery", tags=["discovery"])


def _not_found(kind: str = "VENDOR") -> HTTPException:
    return HTTPException(
        status_code=status.HTTP_404_NOT_FOUND,
        detail={"code": f"{kind}_NOT_FOUND", "message": f"{kind.title()} not found"},
    )


@router.get("/vendors/{vendor_id}/menu", response_model=list[MenuItemResponse])
def get_menu(vendor_id: uuid.UUID, db: Connection = Depends(get_db)) -> list[MenuItemResponse]:
    if db.execute("SELECT 1 FROM vendors WHERE id = %s AND is_active = TRUE", (vendor_id,)).fetchone() is None:
        raise _not_found()
    return [MenuItemResponse.model_validate(row) for row in repository.list_menu(db, vendor_id)]


@router.post("/vendors/{vendor_id}/menu/categories", status_code=status.HTTP_201_CREATED)
def create_menu_category(
    vendor_id: uuid.UUID,
    payload: MenuCategoryCreate,
    db: Connection = Depends(get_db),
    current_user: dict = Depends(get_current_user),
) -> dict:
    require_vendor_manager(db, vendor_id, current_user)
    with db.transaction():
        row = repository.create_category(db, vendor_id, payload.name, payload.position)
    return row


@router.post("/vendors/{vendor_id}/menu/items", response_model=MenuItemResponse, status_code=status.HTTP_201_CREATED)
def create_menu_item(
    vendor_id: uuid.UUID,
    payload: MenuItemCreate,
    db: Connection = Depends(get_db),
    current_user: dict = Depends(get_current_user),
) -> MenuItemResponse:
    require_vendor_manager(db, vendor_id, current_user)
    fields = payload.model_dump()
    if fields["category_id"] and not repository.category_belongs_to_vendor(db, fields["category_id"], vendor_id):
        raise _not_found("CATEGORY")
    with db.transaction():
        row = repository.create_menu_item(db, vendor_id, fields)
    if row is None:
        raise _not_found()
    return MenuItemResponse.model_validate(row)


@router.patch("/vendors/{vendor_id}/menu/items/{item_id}", response_model=MenuItemResponse)
def update_menu_item(
    vendor_id: uuid.UUID,
    item_id: uuid.UUID,
    payload: MenuItemUpdate,
    db: Connection = Depends(get_db),
    current_user: dict = Depends(get_current_user),
) -> MenuItemResponse:
    require_vendor_manager(db, vendor_id, current_user)
    fields = payload.model_dump(exclude_unset=True)
    if fields.get("category_id") and not repository.category_belongs_to_vendor(db, fields["category_id"], vendor_id):
        raise _not_found("CATEGORY")
    with db.transaction():
        row = repository.update_menu_item(db, vendor_id, item_id, fields)
    if row is None:
        raise _not_found("MENU_ITEM")
    return MenuItemResponse.model_validate(row)


@router.delete("/vendors/{vendor_id}/menu/items/{item_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_menu_item(
    vendor_id: uuid.UUID,
    item_id: uuid.UUID,
    db: Connection = Depends(get_db),
    current_user: dict = Depends(get_current_user),
) -> Response:
    require_vendor_manager(db, vendor_id, current_user)
    with db.transaction():
        deleted = repository.delete_menu_item(db, vendor_id, item_id)
    if not deleted:
        raise _not_found("MENU_ITEM")
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.get("/vendors/{vendor_id}/reviews", response_model=list[ReviewResponse])
def get_reviews(
    vendor_id: uuid.UUID,
    limit: int = Query(default=20, ge=1, le=100),
    offset: int = Query(default=0, ge=0, le=100_000),
    db: Connection = Depends(get_db),
) -> list[ReviewResponse]:
    rows = repository.list_reviews(db, vendor_id, limit, offset)
    return [ReviewResponse.model_validate(row) for row in rows]


@router.get("/vendors/{vendor_id}/ratings", response_model=VendorRatingResponse)
def get_vendor_ratings(vendor_id: uuid.UUID, db: Connection = Depends(get_db)) -> VendorRatingResponse:
    row = repository.vendor_ratings(db, vendor_id)
    if row is None:
        raise _not_found()
    return VendorRatingResponse.model_validate(row)


@router.post("/vendors/{vendor_id}/reviews", response_model=ReviewResponse, status_code=status.HTTP_201_CREATED)
def create_review(
    vendor_id: uuid.UUID,
    payload: ReviewCreate,
    request: Request,
    db: Connection = Depends(get_db),
    current_user: dict = Depends(get_current_user),
) -> ReviewResponse:
    enforce_rate_limit(request, f"review:{current_user['id']}", limit=5, window_seconds=86_400)
    if db.execute(
        "SELECT 1 FROM vendor_users WHERE vendor_id = %s AND user_id = %s",
        (vendor_id, current_user["id"]),
    ).fetchone():
        raise HTTPException(status_code=409, detail={"code": "VENDOR_SELF_REVIEW", "message": "Vendor managers cannot review their own vendor"})
    with db.transaction():
        row = repository.create_review(db, vendor_id, current_user["id"], payload.model_dump())
    if row is None:
        if db.execute("SELECT 1 FROM vendors WHERE id = %s AND is_active = TRUE", (vendor_id,)).fetchone() is None:
            raise _not_found()
        raise HTTPException(status_code=409, detail={"code": "REVIEW_EXISTS", "message": "You have already reviewed this vendor"})
    return ReviewResponse.model_validate(row)


@router.post("/reviews/{review_id}/helpful", status_code=status.HTTP_204_NO_CONTENT)
def mark_review_helpful(
    review_id: uuid.UUID,
    request: Request,
    db: Connection = Depends(get_db),
    current_user: dict = Depends(get_current_user),
) -> Response:
    enforce_rate_limit(request, f"helpful-vote:{current_user['id']}", limit=60, window_seconds=3600)
    with db.transaction():
        inserted = repository.add_helpful_vote(db, review_id, current_user["id"])
    if not inserted and db.execute(
        "SELECT 1 FROM reviews WHERE id = %s AND status = 'visible'", (review_id,)
    ).fetchone() is None:
        raise _not_found("REVIEW")
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.get("/favorites", response_model=list[dict])
def get_favorites(
    db: Connection = Depends(get_db),
    current_user: dict = Depends(get_current_user),
) -> list[dict]:
    return repository.list_favorites(db, current_user["id"])


@router.put("/favorites/{vendor_id}", status_code=status.HTTP_204_NO_CONTENT)
def save_favorite(
    vendor_id: uuid.UUID,
    db: Connection = Depends(get_db),
    current_user: dict = Depends(get_current_user),
) -> Response:
    with db.transaction():
        repository.add_favorite(db, current_user["id"], vendor_id)
    if db.execute("SELECT 1 FROM vendors WHERE id = %s AND is_active = TRUE", (vendor_id,)).fetchone() is None:
        raise _not_found()
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.delete("/favorites/{vendor_id}", status_code=status.HTTP_204_NO_CONTENT)
def unsave_favorite(
    vendor_id: uuid.UUID,
    db: Connection = Depends(get_db),
    current_user: dict = Depends(get_current_user),
) -> Response:
    with db.transaction():
        repository.remove_favorite(db, current_user["id"], vendor_id)
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.get("/search", response_model=list[SearchResult])
def search(
    request: Request,
    q: str = Query(min_length=2, max_length=120),
    limit: int = Query(default=30, ge=1, le=100),
    latitude: float | None = Query(default=None, ge=-90, le=90),
    longitude: float | None = Query(default=None, ge=-180, le=180),
    max_price: Decimal | None = Query(default=None, ge=0, max_digits=10, decimal_places=2),
    vendor_type: VendorType | None = None,
    availability: VendorAvailability | None = None,
    db: Connection = Depends(get_db),
) -> list[SearchResult]:
    if (latitude is None) != (longitude is None):
        raise HTTPException(status_code=422, detail={"code": "INVALID_LOCATION", "message": "Latitude and longitude must be provided together"})
    normalized = " ".join(q.split())
    enforce_rate_limit(request, "search", limit=120, window_seconds=60)
    rows = repository.search(
        db, normalized, limit, latitude, longitude, settings.location_stale_after_minutes,
        max_price, vendor_type, availability,
    )
    return [SearchResult.model_validate(row) for row in rows]


@router.get("/hot-now", response_model=list[TrendingDishResponse])
def hot_now(
    request: Request,
    latitude: float | None = Query(default=None, ge=-90, le=90),
    longitude: float | None = Query(default=None, ge=-180, le=180),
    radius_meters: int = Query(default=5000, ge=100, le=20000),
    limit: int = Query(default=20, ge=1, le=100),
    db: Connection = Depends(get_db),
) -> list[TrendingDishResponse]:
    if (latitude is None) != (longitude is None):
        raise HTTPException(status_code=422, detail={"code": "INVALID_LOCATION", "message": "Latitude and longitude must be provided together"})
    enforce_rate_limit(request, "hot-now", limit=60, window_seconds=60)
    rows = repository.get_hot_now(db, latitude, longitude, radius_meters, limit, settings.location_stale_after_minutes)
    return [TrendingDishResponse.model_validate(row) for row in rows]



@router.get("/food-trail")
def food_trail(
    request: Request,
    latitude: float = Query(ge=-90, le=90),
    longitude: float = Query(ge=-180, le=180),
    budget: Decimal = Query(default=Decimal("250"), ge=1, le=5000, max_digits=6, decimal_places=2),
    radius_meters: int = Query(default=2000, ge=250, le=5000),
    vegetarian: bool = False,
    db: Connection = Depends(get_db),
) -> dict:
    enforce_rate_limit(request, "food-trail", limit=30, window_seconds=60)
    return make_trail(db, latitude, longitude, radius_meters, budget, vegetarian,
                      settings.location_stale_after_minutes)
