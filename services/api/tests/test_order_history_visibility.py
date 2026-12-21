from contextlib import closing
from uuid import uuid4

from fastapi import HTTPException
from pydantic import ValidationError
import pytest

from app.api.v1.orders import my_orders, set_order_history_visibility, vendor_orders
from app.schemas.orders import OrderHistoryVisibility
from app.core.config import settings
from app.core.database import connect
from app.migrate import apply_migrations


def test_finished_order_removal_is_private_and_no_removed_order_can_be_restored(tmp_path, monkeypatch):
    monkeypatch.setattr(settings, "database_url", "sqlite:///" + (tmp_path / "history.sqlite3").as_posix())
    apply_migrations()
    apply_migrations()
    customer, stranger, admin, vendor, completed, active, old = (str(uuid4()) for _ in range(7))
    with closing(connect()) as db, db:
        for key, role in [(customer, "user"), (stranger, "user"), (admin, "admin")]:
            db.execute("INSERT INTO users(id,email,display_name,password_hash,platform_role) VALUES(%s,%s,'Fixture','unused',%s)",
                (key, key+"@example.com", role))
        db.execute("INSERT INTO vendors(id,name,slug,vendor_type) VALUES(%s,'Fixture Shop','history-fixture','stall')",(vendor,))
        for oid, status in [(completed, "completed"), (active, "preparing"), (old, "rejected")]:
            db.execute("""INSERT INTO orders(id,vendor_id,customer_id,status,fulfillment_type,payment_method,subtotal,total)
                        VALUES(%s,%s,%s,%s,'pickup','pay_at_vendor',20,20)""",(oid,vendor,customer,status))
        db.execute("UPDATE orders SET customer_hidden=1 WHERE id=%s",(old,))
    actor={"id":customer,"platform_role":"user"}
    with closing(connect()) as db:
        def ids(rows):
            return {str(row.id) for row in rows}
        def apply(oid, hidden, permanent=None):
            return set_order_history_visibility(oid, OrderHistoryVisibility(hidden=hidden, permanent=hidden if permanent is None else permanent), db, actor)
        def history(hidden=False):
            return ids(my_orders(limit=30, hidden=hidden, db=db, current_user=actor))
        assert history()=={completed,active}
        assert history(True)==set()
        with pytest.raises(HTTPException) as unconfirmed:
            apply(completed, True, False)
        assert unconfirmed.value.status_code==409
        with pytest.raises(HTTPException) as active_error:
            apply(active, True)
        assert active_error.value.status_code==409
        with pytest.raises(ValidationError):
            OrderHistoryVisibility(hidden="true")
        actor["id"]=stranger
        with pytest.raises(HTTPException) as private_error:
            apply(completed, True)
        assert private_error.value.status_code==404
        actor["id"]=customer
        assert apply(completed, True).status_code==204
        assert apply(completed, True).status_code==204
        assert history()=={active}
        assert history(True)==set()
        actor.update(id=admin,platform_role="admin")
        assert ids(vendor_orders(vendor, limit=50, db=db, current_user=actor))=={completed,active,old}
        actor.update(id=customer,platform_role="user")
        with pytest.raises(HTTPException) as permanent_error:
            apply(completed, False)
        assert permanent_error.value.status_code==409
        with pytest.raises(HTTPException) as legacy_error:
            apply(old, False)
        assert legacy_error.value.detail["code"]=="ORDER_RESTORE_DISABLED"
        assert history()=={active}
        assert history(True)==set()
