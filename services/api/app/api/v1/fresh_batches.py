import json
from sqlite3 import Connection
from uuid import UUID, uuid4

from fastapi import APIRouter, Depends, HTTPException, Response
from pydantic import BaseModel, StrictBool

from app.api.v1.auth import get_current_user
from app.core.database import get_db
from app.core.permissions import require_vendor_manager

router = APIRouter(prefix="/fresh-batches", tags=["fresh-batches"])
BATCH_SECONDS = 30 * 60


class FollowUpdate(BaseModel):
    following: StrictBool


def _error(status, code):
    return HTTPException(status_code=status, detail={"code": code})


def _vendor(db, vendor_id):
    row = db.execute("SELECT name FROM vendors WHERE id=%s AND is_active=TRUE", (vendor_id,)).fetchone()
    if not row:
        raise _error(404, "VENDOR_NOT_FOUND")
    return row


def _active(db, vendor_id, item_id=None):
    clause = "AND m.id=%s" if item_id is not None else ""
    params = (vendor_id, item_id) if item_id is not None else (vendor_id,)
    return db.execute(
        f"""SELECT b.id, b.menu_item_id, m.name AS item_name, b.published_at, b.expires_at
        FROM fresh_batches b JOIN menu_items m ON m.id=b.menu_item_id
        JOIN vendors v ON v.id=m.vendor_id AND v.is_active=TRUE
        WHERE m.vendor_id=%s AND m.is_available=TRUE AND b.ended_at IS NULL
        AND b.expires_at > unixepoch() {clause}
        ORDER BY b.expires_at, b.id""", params,
    ).fetchall()


@router.get("/vendors/{vendor_id}")
def batches(vendor_id: UUID, db: Connection = Depends(get_db)):
    _vendor(db, vendor_id)
    return _active(db, vendor_id)


@router.get("/vendors/{vendor_id}/follow")
def get_follow(vendor_id: UUID, db: Connection = Depends(get_db), user: dict = Depends(get_current_user)):
    _vendor(db, vendor_id)
    return {"following": db.execute(
        "SELECT 1 FROM fresh_batch_follows WHERE vendor_id=%s AND user_id=%s", (vendor_id, user["id"])
    ).fetchone() is not None}


@router.put("/vendors/{vendor_id}/follow")
def set_follow(vendor_id: UUID, payload: FollowUpdate, db: Connection = Depends(get_db), user: dict = Depends(get_current_user)):
    _vendor(db, vendor_id)
    with db.transaction():
        if payload.following:
            db.execute("INSERT INTO fresh_batch_follows VALUES (%s,%s) ON CONFLICT DO NOTHING", (vendor_id, user["id"]))
        else:
            db.execute("DELETE FROM fresh_batch_follows WHERE vendor_id=%s AND user_id=%s", (vendor_id, user["id"]))
    return {"following": payload.following}


@router.post("/vendors/{vendor_id}/items/{item_id}")
def publish(vendor_id: UUID, item_id: UUID, db: Connection = Depends(get_db), user: dict = Depends(get_current_user)):
    require_vendor_manager(db, vendor_id, user)
    with db.transaction():
        row = db.execute(
            """INSERT INTO fresh_batches(id,menu_item_id,published_at,expires_at)
            SELECT %s,m.id,unixepoch(),unixepoch()+%s FROM menu_items m
            JOIN vendors v ON v.id=m.vendor_id AND v.is_active=TRUE
            WHERE m.id=%s AND m.vendor_id=%s AND m.is_available=TRUE AND NOT EXISTS (
                SELECT 1 FROM fresh_batches b WHERE b.menu_item_id=m.id
                AND b.ended_at IS NULL AND b.expires_at > unixepoch()
            ) RETURNING id""",
            (uuid4(), BATCH_SECONDS, item_id, vendor_id),
        ).fetchone()
        active = _active(db, vendor_id, item_id)
        if not active:
            item = db.execute("SELECT 1 FROM menu_items WHERE id=%s AND vendor_id=%s", (item_id, vendor_id)).fetchone()
            raise _error(409, "BATCH_ITEM_UNAVAILABLE") if item else _error(404, "MENU_ITEM_NOT_FOUND")
        batch = active[0]
        if row:
            vendor = _vendor(db, vendor_id)
            data = json.dumps({"kind": "fresh_batch", "vendor_id": str(vendor_id),
                               "vendor_name": vendor["name"], "item_name": batch["item_name"],
                               "expires_at": batch["expires_at"]})
            followers = db.execute(
                """SELECT f.user_id FROM fresh_batch_follows f
                LEFT JOIN notification_preferences p ON p.user_id=f.user_id
                WHERE f.vendor_id=%s AND f.user_id<>%s AND COALESCE(p.vendor_updates,TRUE)=TRUE""",
                (vendor_id, user["id"])).fetchall()
            db.executemany(
                """INSERT INTO notifications(id,user_id,category,title,body,data,push_status,fresh_batch_id)
                VALUES (%s,%s,'vendor_updates','Fresh batch ready',%s,%s,'skipped',%s)""",
                [(uuid4(), f["user_id"], f"{batch['item_name']} at {vendor['name']}", data, batch["id"]) for f in followers],
            )
        return batch


@router.delete("/vendors/{vendor_id}/batches/{batch_id}", status_code=204)
def sold_out(vendor_id: UUID, batch_id: UUID, db: Connection = Depends(get_db), user: dict = Depends(get_current_user)):
    require_vendor_manager(db, vendor_id, user)
    with db.transaction():
        result = db.execute(
            """UPDATE fresh_batches SET ended_at=COALESCE(ended_at,unixepoch()) WHERE id=%s
            AND menu_item_id IN (SELECT id FROM menu_items WHERE vendor_id=%s) RETURNING id""",
            (batch_id, vendor_id),
        ).fetchone()
        if not result:
            raise _error(404, "BATCH_NOT_FOUND")
    return Response(status_code=204)
