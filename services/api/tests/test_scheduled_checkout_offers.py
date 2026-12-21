from contextlib import closing
from decimal import Decimal
from uuid import uuid4

from fastapi import HTTPException, Response
import pytest

from app.api.v1 import checkout_offers as offers
from app.api.v1.orders import _checkout
from app.core.config import settings
from app.core.database import connect
from app.migrate import apply_migrations
from app.schemas.orders import OrderCreate


def test_scheduled_offer_activation_overlap_checkout_and_cancel(tmp_path, monkeypatch):
    monkeypatch.setattr(settings, "database_url", "sqlite:///" + (tmp_path / "scheduled-offers.db").as_posix())
    clock = [1_800_000_000]
    monkeypatch.setattr(offers, "_clock", lambda: clock[0])
    apply_migrations()
    apply_migrations()
    shop, other, dish, customer, admin = [uuid4() for _ in range(5)]
    manager = {"id": admin, "platform_role": "admin"}
    shopper = {"id": customer, "platform_role": "user"}
    terms = {"discount_paise": 2500, "minimum_paise": 20000, "hours": 1}
    start = clock[0] + 3600

    with closing(connect()) as db:
        with db:
            db.execute("INSERT INTO users(id,email,display_name,password_hash) VALUES(%s,'fixture@example.test','Fixture','unused')", (customer,))
            for vendor in [shop,other]:
                db.execute("INSERT INTO vendors(id,name,slug,vendor_type) VALUES(%s,'Fixture',%s,'stall')", (vendor,str(vendor)))
            db.execute("INSERT INTO vendor_status(vendor_id,status) VALUES(%s,'open')", (shop,))
            db.execute("INSERT INTO menu_items(id,vendor_id,name,price) VALUES(%s,%s,'Fixture dosa',125)", (dish,shop))

        def rejects(code, fn):
            with pytest.raises(HTTPException) as exc:
                fn()
            assert exc.value.status_code == code
        def schedule(when, vendor=shop, user=manager):
            return offers.schedule_offer(vendor, offers.ScheduledOfferUpdate(**terms, starts_at=when), db, user)
        def immediate(**adjustment):
            return offers.set_offer(shop, offers.OfferUpdate(**(terms | adjustment)), db, manager)
        def checkout(offer_id):
            payload = OrderCreate(vendor_id=shop,items=[{"menu_item_id":dish,"quantity":2}],offer_id=offer_id)
            with db:
                db.execute("BEGIN IMMEDIATE")
                return _checkout(payload, db, customer)

        rejects(403, lambda:schedule(start,user=shopper))
        rejects(403, lambda:offers.list_schedule(shop,Response(),db,shopper))
        rejects(422, lambda:schedule(clock[0]))
        future_start = clock[0]+365*86400
        future = offers.schedule_offer(shop,offers.ScheduledOfferUpdate(discount_paise=2500,minimum_paise=20000,duration_minutes=90,starts_at=future_start),db,manager)
        assert future["expires_at"] == future_start + 5400
        assert offers.get_offer(shop, Response(), db) is None
        offers.end_offer(shop, future["id"], db, manager)
        first = schedule(start)
        second = schedule(start+3600)
        rejects(409, lambda:schedule(start+1))
        rejects(409, lambda:immediate(hours=2))
        manual = immediate()
        response = Response()
        assert [row["id"] for row in offers.list_schedule(shop,response,db,manager)] == [manual["id"],first["id"],second["id"]]
        assert response.headers["cache-control"] == "private, no-store"
        assert offers.get_offer(shop,Response(),db)["id"] == manual["id"]
        rejects(409, lambda:checkout(first["id"]))
        assert offers.get_offer(other,Response(),db) is None

        clock[0] = start
        assert offers.get_offer(shop,Response(),db)["id"] == first["id"]
        assert checkout(first["id"]).total == Decimal("225.00")
        rejects(409, lambda:checkout(manual["id"]))
        clock[0] = start+3600
        assert offers.get_offer(shop,Response(),db)["id"] == second["id"]
        rejects(409, lambda:checkout(first["id"]))
        offers.end_offer(other,second["id"],db,manager)
        assert offers.get_offer(shop,Response(),db)["id"] == second["id"]
        offers.end_offer(shop,second["id"],db,manager)
        assert offers.get_offer(shop,Response(),db) is None
        assert offers.list_schedule(shop,Response(),db,manager) == []
        assert db.execute("SELECT total,discount_paise FROM orders").fetchone()["discount_paise"]==2500
