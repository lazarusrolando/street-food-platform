import uuid

from fastapi import APIRouter, Depends, HTTPException, Response
from pydantic import BaseModel, Field
from sqlite3 import Connection

from app.api.v1.auth import get_current_user
from app.core.config import settings
from app.core.database import get_db
from app.core.google_routes import google_delivery_route
from app.repositories.locations import get_latest_location

router = APIRouter(prefix="/orders", tags=["delivery tracking"])
TERMINAL = {"completed", "cancelled", "rejected"}


class DriverPoint(BaseModel):
    sharing_id: uuid.UUID
    latitude: float = Field(ge=-90, le=90, allow_inf_nan=False)
    longitude: float = Field(ge=-180, le=180, allow_inf_nan=False)


def missing():
    return HTTPException(404, "Delivery order not found")


def conflict(message):
    return HTTPException(409, message)


def member(db, vendor_id, user_id):
    return db.execute(
        """SELECT 1 FROM vendor_users vu JOIN vendors v ON v.id = vu.vendor_id
           JOIN users u ON u.id = vu.user_id AND u.is_active
           WHERE vu.vendor_id = %s AND vu.user_id = %s AND v.is_active""",
        (vendor_id, user_id),
    ).fetchone() is not None


def driver_order(db, order_id, user_id):
    row = db.execute("SELECT * FROM orders WHERE id = %s AND fulfillment_type = 'delivery'", (order_id,)).fetchone()
    if not row or not member(db, row["vendor_id"], user_id):
        raise missing()
    if row["status"] != "ready":
        raise conflict("The shop must mark the delivery ready before a driver can start.")
    return row


def point(latitude, longitude):
    return {"latitude": latitude, "longitude": longitude} if latitude is not None and longitude is not None else None


def order_points(db, order):
    location = get_latest_location(db, order["vendor_id"], settings.location_stale_after_minutes)
    return {
        "shop": point(location["latitude"], location["longitude"]) if location and location["freshness"] in {"live", "fixed"} else None,
        "dropoff": point(order["delivery_latitude"], order["delivery_longitude"]),
    }


@router.get("/vendors/{vendor_id}/deliveries")
def available(vendor_id: uuid.UUID, response: Response, db: Connection = Depends(get_db), user: dict = Depends(get_current_user)):
    response.headers["Cache-Control"] = "no-store"
    if not member(db, vendor_id, user["id"]):
        raise missing()
    return db.execute(
        """SELECT o.id, COALESCE(t.driver_id = %s, FALSE) AS yours
           FROM orders o LEFT JOIN delivery_tracking t ON t.order_id = o.id
             AND EXISTS (SELECT 1 FROM vendor_users vu JOIN users u ON u.id = vu.user_id AND u.is_active
                         WHERE vu.vendor_id = o.vendor_id AND vu.user_id = t.driver_id)
           WHERE o.vendor_id = %s AND o.fulfillment_type = 'delivery' AND o.status = 'ready'
             AND (t.driver_id IS NULL OR t.driver_id = %s)
           ORDER BY o.created_at LIMIT 50""", (user["id"], vendor_id, user["id"])
    ).fetchall()


@router.get("/{order_id}/tracking")
def track(order_id: uuid.UUID, response: Response, db: Connection = Depends(get_db), user: dict = Depends(get_current_user)):
    response.headers["Cache-Control"] = "no-store"
    order = db.execute(
        "SELECT * FROM orders WHERE id = %s AND customer_id = %s AND fulfillment_type = 'delivery'",
        (order_id, user["id"]),
    ).fetchone()
    if not order:
        raise missing()
    if order["status"] in TERMINAL:
        return {"status": order["status"], "shop": None, "dropoff": None, "driver": None, "updated_at": None}
    active = db.execute(
        """SELECT t.latitude, t.longitude, t.updated_at FROM delivery_tracking t
           JOIN vendor_users vu ON vu.user_id=t.driver_id AND vu.vendor_id=%s
           JOIN vendors v ON v.id=vu.vendor_id AND v.is_active
           JOIN users u ON u.id=t.driver_id AND u.is_active
           WHERE t.order_id=%s AND t.sharing_id IS NOT NULL
             AND datetime(t.updated_at) >= datetime('now', '-75 seconds')""",
        (order["vendor_id"], order_id),
    ).fetchone() if order["status"] == "ready" else None
    routes_on = bool(settings.google_routes_api_key and settings.google_routes_api_key.get_secret_value().strip())
    return {"status": order["status"], **order_points(db, order), "route_enabled": routes_on,
            "driver": point(active["latitude"], active["longitude"]) if active else None,
            "updated_at": active["updated_at"] if active else None}


@router.get("/{order_id}/tracking/route")
def tracking_route(order_id: uuid.UUID, response: Response, db: Connection = Depends(get_db), user: dict = Depends(get_current_user)):
    trip = track(order_id, response, db, user)
    if not trip.get("route_enabled"):
        raise HTTPException(404, "In-app road directions are not enabled.")
    origin, destination = trip["driver"] or trip["shop"], trip["dropoff"]
    if not origin or not destination or origin == destination:
        return None
    route = google_delivery_route(
        settings.google_routes_api_key.get_secret_value().strip(), order_id, origin, destination,
    )
    return {**route, "from_rider": bool(trip["driver"])} if route else None


@router.post("/{order_id}/tracking/start")
def start(order_id: uuid.UUID, response: Response, db: Connection = Depends(get_db), user: dict = Depends(get_current_user)):
    response.headers["Cache-Control"] = "no-store"
    with db:
        db.execute("BEGIN IMMEDIATE")
        order = driver_order(db, order_id, user["id"])
        sharing_id = uuid.uuid4()
        claim = db.execute(
            """INSERT INTO delivery_tracking (order_id, driver_id, sharing_id) VALUES (%s,%s,%s)
               ON CONFLICT(order_id) DO UPDATE SET driver_id=excluded.driver_id, sharing_id=excluded.sharing_id,
                   latitude=NULL, longitude=NULL, updated_at=NULL
               WHERE delivery_tracking.driver_id=excluded.driver_id OR NOT EXISTS (
                   SELECT 1 FROM vendor_users vu JOIN users u ON u.id=vu.user_id AND u.is_active
                   WHERE vu.vendor_id=%s AND vu.user_id=delivery_tracking.driver_id
               ) RETURNING order_id""",
            (order_id, user["id"], sharing_id, order["vendor_id"]),
        ).fetchone()
        if not claim:
            raise conflict("Another driver has already claimed this order.")
        return {"sharing_id": sharing_id, "delivery_address": order["delivery_address"], **order_points(db, order)}


@router.put("/{order_id}/tracking/position", status_code=204)
def update_position(order_id: uuid.UUID, payload: DriverPoint, db: Connection = Depends(get_db), user: dict = Depends(get_current_user)):
    with db:
        db.execute("BEGIN IMMEDIATE")
        driver_order(db, order_id, user["id"])
        row = db.execute(
            """UPDATE delivery_tracking SET latitude=%s, longitude=%s,
               updated_at=strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
               WHERE order_id=%s AND driver_id=%s AND sharing_id=%s RETURNING order_id""",
            (payload.latitude, payload.longitude, order_id, user["id"], payload.sharing_id),
        ).fetchone()
        if not row:
            raise conflict("Start location sharing for this delivery first.")
    return Response(status_code=204)


@router.delete("/{order_id}/tracking", status_code=204)
def stop(order_id: uuid.UUID, sharing_id: uuid.UUID, db: Connection = Depends(get_db), user: dict = Depends(get_current_user)):
    with db:
        db.execute(
            """UPDATE delivery_tracking SET sharing_id=NULL, latitude=NULL, longitude=NULL, updated_at=NULL
               WHERE order_id=%s AND driver_id=%s AND sharing_id=%s""",
            (order_id, user["id"], sharing_id),
        )
    return Response(status_code=204)


@router.post("/{order_id}/tracking/delivered", status_code=204)
def delivered(order_id: uuid.UUID, db: Connection = Depends(get_db), user: dict = Depends(get_current_user)):
    with db:
        db.execute("BEGIN IMMEDIATE")
        driver_order(db, order_id, user["id"])
        row = db.execute("SELECT 1 FROM delivery_tracking WHERE order_id=%s AND driver_id=%s", (order_id, user["id"])).fetchone()
        if not row:
            raise missing()
        db.execute("UPDATE orders SET status='completed', updated_at=CURRENT_TIMESTAMP WHERE id=%s", (order_id,))
    return Response(status_code=204)
