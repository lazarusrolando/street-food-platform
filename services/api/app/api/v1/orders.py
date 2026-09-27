import uuid
from decimal import Decimal

from fastapi import APIRouter, Depends, HTTPException, Query, Request, status
from sqlite3 import Connection

from app.api.v1.auth import get_current_user
from app.core.database import get_db
from app.core.config import settings
from app.core.permissions import require_vendor_manager
from app.core.rate_limit import enforce_rate_limit
from app.repositories import orders as repository
from app.schemas.orders import OrderCreate, OrderResponse, OrderStatusUpdate

router = APIRouter(prefix="/orders", tags=["orders"])


def _order_not_found() -> HTTPException:
    return HTTPException(status_code=404, detail={"code": "ORDER_NOT_FOUND", "message": "Order not found"})


@router.post("", response_model=OrderResponse, status_code=status.HTTP_201_CREATED)
def place_order(
    payload: OrderCreate,
    request: Request,
    db: Connection = Depends(get_db),
    current_user: dict = Depends(get_current_user),
) -> OrderResponse:
    enforce_rate_limit(request, f"order-create:{current_user['id']}", limit=10, window_seconds=3600)
    if db.execute(
        "SELECT 1 FROM vendor_users WHERE vendor_id = %s AND user_id = %s",
        (payload.vendor_id, current_user["id"]),
    ).fetchone():
        raise HTTPException(status_code=400, detail={"code": "VENDOR_CANNOT_ORDER", "message": "Vendor accounts cannot order from their own vendor"})

    status_row = db.execute(
        """
        SELECT s.status, v.is_active FROM vendors v
        LEFT JOIN vendor_status s ON s.vendor_id = v.id WHERE v.id = %s
        """,
        (payload.vendor_id,),
    ).fetchone()
    if status_row is None or not status_row["is_active"]:
        raise HTTPException(status_code=404, detail={"code": "VENDOR_NOT_FOUND", "message": "Vendor not found"})
    if status_row["status"] != "open":
        raise HTTPException(status_code=409, detail={"code": "VENDOR_NOT_ACCEPTING_ORDERS", "message": "This vendor is not accepting orders right now"})

    delivery_fee = Decimal("0.00")
    if payload.fulfillment_type == "delivery":
        quote = repository.get_delivery_quote(
            db, payload.vendor_id, payload.delivery_latitude, payload.delivery_longitude,
            settings.location_stale_after_minutes,
        )
        if quote is None or quote["distance_meters"] is None:
            raise HTTPException(status_code=409, detail={"code": "DELIVERY_LOCATION_UNAVAILABLE", "message": "The vendor has not shared a current or fixed delivery location"})
        if not quote["delivery_enabled"]:
            raise HTTPException(status_code=409, detail={"code": "DELIVERY_UNAVAILABLE", "message": "This vendor is not offering delivery"})
        if quote["distance_meters"] > quote["delivery_radius_m"]:
            raise HTTPException(status_code=422, detail={"code": "OUTSIDE_DELIVERY_AREA", "message": "This address is outside the vendor's delivery area"})
        delivery_fee = Decimal(quote["delivery_fee"])

    requested_ids = [line.menu_item_id for line in payload.items]
    item_rows = repository.get_orderable_items(db, payload.vendor_id, requested_ids)
    by_id = {row["id"]: row for row in item_rows}
    if len(by_id) != len(requested_ids):
        raise HTTPException(status_code=404, detail={"code": "MENU_ITEM_NOT_FOUND", "message": "One or more menu items are no longer available"})
    if any(not row["is_available"] for row in item_rows):
        raise HTTPException(status_code=409, detail={"code": "MENU_ITEM_UNAVAILABLE", "message": "One or more items are sold out"})

    normalized = [
        {**by_id[line.menu_item_id], "quantity": line.quantity}
        for line in payload.items
    ]
    subtotal = sum((Decimal(row["price"]) * row["quantity"] for row in normalized), Decimal("0.00"))
    order_id = uuid.uuid4()
    with db.transaction():
        repository.create_order(
            db, order_id, current_user["id"], payload.vendor_id, normalized,
            payload.customer_note, subtotal, payload.fulfillment_type,
            payload.payment_method, delivery_fee, payload.delivery_address,
            payload.delivery_latitude, payload.delivery_longitude,
        )
        order = repository.get_order_for_customer(db, order_id, current_user["id"])
    if order is None:
        raise _order_not_found()
    return OrderResponse.model_validate(order)


@router.get("/mine", response_model=list[OrderResponse])
def my_orders(
    limit: int = Query(default=30, ge=1, le=100),
    db: Connection = Depends(get_db),
    current_user: dict = Depends(get_current_user),
) -> list[OrderResponse]:
    return [OrderResponse.model_validate(row) for row in repository.get_customer_orders(db, current_user["id"], limit)]


@router.get("/vendors/{vendor_id}", response_model=list[OrderResponse])
def vendor_orders(
    vendor_id: uuid.UUID,
    limit: int = Query(default=50, ge=1, le=100),
    db: Connection = Depends(get_db),
    current_user: dict = Depends(get_current_user),
) -> list[OrderResponse]:
    require_vendor_manager(db, vendor_id, current_user)
    return [OrderResponse.model_validate(row) for row in repository.get_vendor_orders(db, vendor_id, limit)]


@router.patch("/{order_id}/status", response_model=OrderResponse)
def update_order_status(
    order_id: uuid.UUID,
    payload: OrderStatusUpdate,
    db: Connection = Depends(get_db),
    current_user: dict = Depends(get_current_user),
) -> OrderResponse:
    order_vendor = db.execute("SELECT vendor_id FROM orders WHERE id = %s", (order_id,)).fetchone()
    if order_vendor is None:
        raise _order_not_found()
    require_vendor_manager(db, order_vendor["vendor_id"], current_user)
    try:
        with db.transaction():
            order = repository.update_vendor_order_status(db, order_id, order_vendor["vendor_id"], payload.status)
    except ValueError as exc:
        raise HTTPException(status_code=409, detail={"code": "INVALID_ORDER_TRANSITION", "message": str(exc)}) from exc
    if order is None:
        raise _order_not_found()
    return OrderResponse.model_validate(order)


@router.post("/{order_id}/cancel", response_model=OrderResponse)
def cancel_order(
    order_id: uuid.UUID,
    db: Connection = Depends(get_db),
    current_user: dict = Depends(get_current_user),
) -> OrderResponse:
    try:
        with db.transaction():
            order = repository.cancel_customer_order(db, order_id, current_user["id"])
    except ValueError as exc:
        raise HTTPException(status_code=409, detail={"code": "ORDER_CANNOT_BE_CANCELLED", "message": str(exc)}) from exc
    if order is None:
        raise _order_not_found()
    return OrderResponse.model_validate(order)

