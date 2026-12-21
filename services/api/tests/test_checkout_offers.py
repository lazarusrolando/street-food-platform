from contextlib import closing
from decimal import Decimal
from uuid import uuid4

from fastapi import HTTPException
import pytest

from app.api.v1.checkout_offers import OfferUpdate, active_offer, end_offer, set_offer
from app.api.v1.orders import _checkout
from app.core.config import settings
from app.core.database import connect
from app.migrate import apply_migrations
from app.repositories.orders import get_vendor_orders
from app.schemas.orders import OrderCreate


def test_shop_scoped_offer_uses_server_subtotal_and_preserves_order_total(tmp_path, monkeypatch):
    monkeypatch.setattr(settings, "database_url", "sqlite:///" + (tmp_path / "offers.db").as_posix())
    apply_migrations()
    apply_migrations()
    customer, admin, shop, other, dish = [uuid4() for _ in range(5)]
    shopper = {"id": customer, "platform_role": "user"}
    manager = {"id": admin, "platform_role": "admin"}
    with closing(connect()) as db:
        with db:
            for user in (shopper, manager):
                db.execute("INSERT INTO users(id,email,display_name,password_hash,platform_role) VALUES(%s,%s,'Fixture','unused',%s)",
                           (user["id"], f"{user['id']}@example.com", user["platform_role"]))
            for vendor in (shop, other):
                db.execute("INSERT INTO vendors(id,name,slug,vendor_type) VALUES(%s,'Fixture',%s,'stall')",(vendor,str(vendor)))
            db.execute("INSERT INTO vendor_status(vendor_id,status) VALUES(%s,'open')",(shop,))
            db.execute("INSERT INTO menu_items(id,vendor_id,name,price) VALUES(%s,%s,'Fixture dosa',125.55)",(dish,shop))
        fields=OfferUpdate(discount_paise=2505,minimum_paise=20000,hours=24)
        def status(code, fn):
            with pytest.raises(HTTPException) as err:
                fn()
            assert err.value.status_code==code
        status(403,lambda:set_offer(shop,fields,db,shopper))
        offer=set_offer(shop,fields,db,manager)
        cross=set_offer(other,fields,db,manager)
        def buy(id=None,quantity=2):
            with db:
                db.execute("BEGIN IMMEDIATE")
                return _checkout(OrderCreate(vendor_id=shop,items=[{"menu_item_id":dish,"quantity":quantity}],offer_id=id),db,customer)
        status(409,lambda:buy(cross["id"]))
        status(422,lambda:buy(offer["id"],1))
        order=buy(offer["id"])
        assert order.subtotal==Decimal("251.10")
        assert order.discount==Decimal("25.05")
        assert order.total==Decimal("226.05")
        assert buy().total==Decimal("251.10")
        next_offer=set_offer(shop, fields,db,manager)
        end_offer(shop,offer["id"],db,manager)
        assert active_offer(db,shop)["id"]==next_offer["id"]
        status(409,lambda:buy(offer["id"]))
        with db:
            db.execute("UPDATE vendor_checkout_offers SET expires_at=unixepoch()-1 WHERE vendor_id=%s",(shop,))
        status(409,lambda:buy(next_offer["id"]))
        assert active_offer(db,shop) is None
        admin_order=next(row for row in get_vendor_orders(db,shop,10) if row["id"]==str(order.id))
        assert admin_order["total"]==Decimal("226.05") and admin_order["discount"]==Decimal("25.05")
