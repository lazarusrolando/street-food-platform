from contextlib import closing
from decimal import Decimal
from sqlite3 import OperationalError
from uuid import uuid4

from fastapi import HTTPException, Request
import pytest

from app.api.v1 import orders
from app.core.config import settings
from app.core.database import connect
from app.migrate import apply_migrations
from app.repositories.locations import get_latest_location
from app.schemas.orders import OrderCreate


@pytest.fixture
def checkout(tmp_path, monkeypatch):
    monkeypatch.setattr(settings, "database_url", "sqlite:///" + (tmp_path / "checkout.sqlite3").as_posix())
    apply_migrations()
    customer, vendor, item = (uuid4() for _ in range(3))
    with closing(connect()) as db:
        db.execute("INSERT INTO users (id,email,display_name,password_hash) VALUES (%s,%s,%s,%s)",
                   (customer, "fixture@example.com", "Checkout fixture", "unused"))
        db.execute("INSERT INTO vendors (id,name,slug,vendor_type,delivery_enabled,delivery_fee,delivery_radius_m) "
                   "VALUES (%s,%s,%s,'stall',TRUE,0.20,300)", (vendor, "Fixture shop", "test-shop"))
        db.execute("INSERT INTO vendor_status (vendor_id,status) VALUES (%s,'open')", (vendor,))
        db.execute("INSERT INTO menu_items (id,vendor_id,name,price) VALUES (%s,%s,'Test dish',0.10)", (item, vendor))
        db.execute("INSERT INTO vendor_locations (id,vendor_id,location_type,latitude,longitude) VALUES "
                   "(%s,%s,'fixed',13.08,80.27)", (uuid4(), vendor))
        db.commit()
        yield db, customer, vendor, item


def test_fractional_delivery_fee_and_line_quantity_round_to_cents(checkout, monkeypatch):
    db, customer, vendor, item = checkout
    request = Request({"type": "http", "headers": [], "client": ("127.0.0.1", 12345)})
    original = orders.repository.get_orderable_items

    def validate_while_locked(connection, *args):
        assert connection.in_transaction
        with closing(connect()) as competitor:
            competitor.execute("PRAGMA busy_timeout=0")
            with pytest.raises(OperationalError, match="database is locked"):
                competitor.execute("BEGIN IMMEDIATE")
        return original(connection, *args)

    monkeypatch.setattr(orders.repository, "get_orderable_items", validate_while_locked)

    def place(qty):
        payload = OrderCreate(vendor_id=vendor, items=[{"menu_item_id": item, "quantity": qty}],
                              fulfillment_type="delivery", payment_method="cash_on_delivery",
                              delivery_address="Fixture block", delivery_latitude=13.08, delivery_longitude=80.27)
        return orders.place_order(payload, request, db, {"id": customer})

    first = place(1)
    assert (first.subtotal, first.delivery_fee, first.total) == tuple(map(Decimal, ("0.10", "0.20", "0.30")))
    multi = place(3)
    assert (multi.subtotal, multi.delivery_fee, multi.total) == tuple(map(Decimal, ("0.30", "0.20", "0.50")))
    assert multi.items[0].line_total == Decimal("0.30")
    assert multi.model_dump(mode="json")["items"][0]["line_total"] == "0.30"
    assert not db.in_transaction


def test_outside_radius_and_unusable_locations_reject_without_order(checkout):
    db, customer, vendor, item = checkout
    request = Request({"type": "http", "headers": [], "client": ("127.0.0.1", 12345)})
    payload = OrderCreate(vendor_id=vendor, items=[{"menu_item_id": item, "quantity": 1}],
                          fulfillment_type="delivery", payment_method="cash_on_delivery",
                          delivery_address="Fixture block", delivery_latitude=13.09, delivery_longitude=80.27)
    with pytest.raises(HTTPException) as outside:
        orders.place_order(payload, request, db, {"id": customer})
    assert outside.value.status_code == 422 and outside.value.detail["code"] == "OUTSIDE_DELIVERY_AREA"
    assert not db.in_transaction

    db.execute("UPDATE vendor_locations SET is_active=FALSE WHERE vendor_id=%s", (vendor,))
    assert get_latest_location(db, vendor, 15)["freshness"] == "stale"
    db.execute("INSERT INTO vendor_locations (id,vendor_id,location_type,latitude,longitude) "
               "VALUES (%s,%s,'live',13.08,80.27)", (uuid4(), vendor))
    db.commit()
    assert get_latest_location(db, vendor, 15)["freshness"] == "stale"
    with pytest.raises(HTTPException) as unavailable:
        orders.place_order(payload, request, db, {"id": customer})
    assert unavailable.value.status_code == 409 and unavailable.value.detail["code"] == "DELIVERY_LOCATION_UNAVAILABLE"
    assert db.execute("SELECT COUNT(*) AS n FROM orders").fetchone()["n"] == 0