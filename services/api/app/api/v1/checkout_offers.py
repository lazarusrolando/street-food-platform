from sqlite3 import Connection
from time import time
from uuid import UUID, uuid4

from fastapi import APIRouter, Depends, HTTPException, Response
from pydantic import BaseModel, Field, model_validator

from app.api.v1.auth import get_current_user
from app.core.database import get_db
from app.core.permissions import require_vendor_manager

router = APIRouter(prefix="/checkout-offers", tags=["checkout-offers"])
MAX_CALENDAR_TIMESTAMP = 253402300799  # Last second of the four-digit-year calendar.


class OfferUpdate(BaseModel):
    discount_paise: int = Field(strict=True, ge=100, le=10_000_000)
    minimum_paise: int = Field(strict=True, gt=100, le=100_000_000)
    hours: int | None = Field(default=None, strict=True, ge=1, le=168)
    duration_minutes: int | None = Field(default=None, strict=True, ge=60, le=10080)

    @property
    def duration_seconds(self):
        return (self.duration_minutes if self.duration_minutes is not None else self.hours * 60) * 60

    @model_validator(mode="after")
    def minimum_above_discount(self):
        if (self.hours is None) == (self.duration_minutes is None):
            raise ValueError("Supply either hours or duration_minutes, not both.")
        if self.minimum_paise <= self.discount_paise:
            raise ValueError("Minimum order subtotal must exceed the discount.")
        return self


class ScheduledOfferUpdate(OfferUpdate):
    starts_at: int = Field(strict=True, gt=0)


def _clock():
    return int(time())


def _conflict():
    return HTTPException(409, detail={"code": "OFFER_OVERLAP", "message": "This offer overlaps another offer for this stall."})


def _scheduled_overlaps(db, vendor_id, start, end):
    return db.execute(
        """SELECT 1 FROM vendor_scheduled_offers
        WHERE vendor_id=%s AND starts_at < %s AND expires_at > %s LIMIT 1""", (vendor_id, end, start)
    ).fetchone() is not None


def active_offer(db, vendor_id):
    now = _clock()
    return db.execute(
        """SELECT * FROM (
            SELECT o.id,o.discount_paise,o.minimum_paise,o.expires_at
            FROM vendor_checkout_offers o JOIN vendors v ON v.id=o.vendor_id
            WHERE o.vendor_id=%s AND o.expires_at > %s AND v.is_active=TRUE
            UNION ALL
            SELECT o.id,o.discount_paise,o.minimum_paise,o.expires_at
            FROM vendor_scheduled_offers o JOIN vendors v ON v.id=o.vendor_id
            WHERE o.vendor_id=%s AND o.starts_at <= %s AND o.expires_at > %s AND v.is_active=TRUE
        ) LIMIT 1""", (vendor_id, now, vendor_id, now, now),
    ).fetchone()


@router.get("/vendors/{vendor_id}")
def get_offer(vendor_id: UUID, response: Response, db: Connection = Depends(get_db)):
    response.headers["Cache-Control"] = "no-store"
    return active_offer(db, vendor_id)


@router.get("/vendors/{vendor_id}/schedule")
def list_schedule(vendor_id: UUID, response: Response, db: Connection = Depends(get_db),
                  user: dict = Depends(get_current_user)):
    require_vendor_manager(db, vendor_id, user)
    response.headers["Cache-Control"] = "private, no-store"
    now = _clock()
    return db.execute(
        """SELECT id,discount_paise,minimum_paise,NULL AS starts_at,expires_at
        FROM vendor_checkout_offers WHERE vendor_id=%s AND expires_at > %s
        UNION ALL
        SELECT id,discount_paise,minimum_paise,starts_at,expires_at
        FROM vendor_scheduled_offers WHERE vendor_id=%s AND expires_at > %s
        ORDER BY starts_at, expires_at""", (vendor_id, now, vendor_id, now)
    ).fetchall()


@router.post("/vendors/{vendor_id}/schedule", status_code=201)
def schedule_offer(vendor_id: UUID, payload: ScheduledOfferUpdate, db: Connection = Depends(get_db),
                   user: dict = Depends(get_current_user)):
    with db:
        db.execute("BEGIN IMMEDIATE")
        require_vendor_manager(db, vendor_id, user)
        now, start = _clock(), payload.starts_at
        end = start + payload.duration_seconds
        if start <= now or end > MAX_CALENDAR_TIMESTAMP:
            raise HTTPException(422, detail={"code": "OFFER_START_INVALID", "message": "Choose a valid future start date and time."})
        if _scheduled_overlaps(db, vendor_id, start, end) or db.execute(
            "SELECT 1 FROM vendor_checkout_offers WHERE vendor_id=%s AND expires_at > %s", (vendor_id, start),
        ).fetchone():
            raise _conflict()
        return db.execute(
            """INSERT INTO vendor_scheduled_offers(id,vendor_id,discount_paise,minimum_paise,starts_at,expires_at)
            VALUES(%s,%s,%s,%s,%s,%s) RETURNING id,discount_paise,minimum_paise,starts_at,expires_at""",
            (uuid4(), vendor_id, payload.discount_paise, payload.minimum_paise, start, end),
        ).fetchone()


@router.put("/vendors/{vendor_id}")
def set_offer(vendor_id: UUID, payload: OfferUpdate, db: Connection = Depends(get_db),
              user: dict = Depends(get_current_user)):
    with db:
        db.execute("BEGIN IMMEDIATE")
        require_vendor_manager(db, vendor_id, user)
        now = _clock()
        end = now + payload.duration_seconds
        if _scheduled_overlaps(db, vendor_id, now, end):
            raise _conflict()
        return db.execute(
            """INSERT INTO vendor_checkout_offers(vendor_id,id,discount_paise,minimum_paise,expires_at)
            VALUES(%s,%s,%s,%s,%s) ON CONFLICT(vendor_id) DO UPDATE SET
            id=excluded.id,discount_paise=excluded.discount_paise,minimum_paise=excluded.minimum_paise,
            expires_at=excluded.expires_at RETURNING id,discount_paise,minimum_paise,expires_at""",
            (vendor_id, uuid4(), payload.discount_paise, payload.minimum_paise, end),
        ).fetchone()


@router.delete("/vendors/{vendor_id}/{offer_id}", status_code=204)
def end_offer(vendor_id: UUID, offer_id: UUID, db: Connection = Depends(get_db),
              user: dict = Depends(get_current_user)):
    require_vendor_manager(db, vendor_id, user)
    with db.transaction():
        db.execute("DELETE FROM vendor_checkout_offers WHERE vendor_id=%s AND id=%s", (vendor_id, offer_id))
        db.execute("DELETE FROM vendor_scheduled_offers WHERE vendor_id=%s AND id=%s", (vendor_id, offer_id))
    return Response(status_code=204)
