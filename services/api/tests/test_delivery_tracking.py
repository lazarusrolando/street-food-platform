from contextlib import closing
from fastapi import HTTPException, Response
from app.core.config import settings
from app.core.database import connect
from app.migrate import apply_migrations
from app.seed_dev import seed_development_data
from app.api.v1.delivery_tracking import available, track, start, stop, update_position, delivered, DriverPoint
from app.main import app
from uuid import uuid4
def test_delivery_tracking_lifecycle(tmp_path, monkeypatch):
    monkeypatch.setattr(settings,"database_url","sqlite:///"+(tmp_path / "tracking.sqlite3").as_posix())
    apply_migrations()
    apply_migrations()
    seed_development_data()
    assert '/api/v1/orders/{order_id}/tracking' in app.openapi()['paths']
    with closing(connect()) as db:
        vendor=db.execute("SELECT v.id FROM vendors v JOIN vendor_locations l ON l.vendor_id=v.id WHERE l.location_type='fixed' AND l.is_active AND v.is_active LIMIT 1").fetchone()["id"]
        def make_user():
            uid=str(uuid4())
            db.execute("INSERT INTO users(id,display_name,phone_number,password_hash) VALUES (%s,%s,%s,%s)",(uid,"Tracking fixture",str(int(uuid4().hex[:12],16))[:12],"unused"))
            return {"id":uid}
        customer,driver,other_driver,stranger=[make_user() for _ in range(4)]
        for u in (driver,other_driver):
            db.execute("INSERT INTO vendor_users(vendor_id,user_id,role) VALUES (%s,%s,'staff')",(vendor,u["id"]))
        oid=uuid4()
        db.execute("""INSERT INTO orders(id,vendor_id,customer_id,status,fulfillment_type,payment_method,subtotal,total,delivery_address,delivery_latitude,delivery_longitude)
                      VALUES (%s,%s,%s,'ready','delivery','cash_on_delivery',10,10,'Test address',13.05,80.26)""",(oid,vendor,customer["id"]))
        db.commit()
        def rejects(code,action):
            try: action()
            except HTTPException as e: assert e.status_code==code,(e.status_code,e.detail)
            else: raise AssertionError("Expected rejection")
        assert available(vendor,Response(),db,driver)[0]["id"]==str(oid)
        rejects(404,lambda: track(oid,Response(),db,stranger))
        rejects(404,lambda: start(oid,Response(),db,stranger))
        assert available(vendor,Response(),db,driver)[0]["yours"] == 0
        first=start(oid,Response(),db,driver)
        rejects(409,lambda: start(oid,Response(),db,other_driver))
        assert available(vendor,Response(),db,other_driver)==[]
        def payload(session,lat): return DriverPoint(sharing_id=session["sharing_id"],latitude=lat,longitude=80.25)
        update_position(oid,payload(first,13.04),db,driver)
        visible=track(oid,Response(),db,customer)
        assert visible["shop"] and visible["dropoff"] and visible["driver"]["latitude"]==13.04
        db.execute("UPDATE delivery_tracking SET updated_at=datetime('now','-90 seconds') WHERE order_id=%s",(oid,))
        db.commit()
        assert track(oid,Response(),db,customer)["driver"] is None
        stop(oid,first["sharing_id"],db,driver)
        second=start(oid,Response(),db,driver)
        rejects(409,lambda: update_position(oid,payload(first,13.04),db,driver))
        update_position(oid,payload(second,13.046),db,driver)
        assert track(oid,Response(),db,customer)["driver"]["latitude"]==13.046
        # An inactive or removed courier cannot keep a ready order locked.
        db.execute("UPDATE users SET is_active=FALSE WHERE id=%s",(driver["id"],))
        db.commit()
        assert track(oid,Response(),db,customer)["driver"] is None
        assert available(vendor,Response(),db,other_driver)[0]["yours"] == 0
        replacement=start(oid,Response(),db,other_driver)
        assert track(oid,Response(),db,customer)["driver"] is None
        rejects(404,lambda: update_position(oid,payload(second,13.04),db,driver))
        update_position(oid,payload(replacement,13.049),db,other_driver)
        assert track(oid,Response(),db,customer)["driver"]["latitude"]==13.049
        delivered(oid,db,other_driver)
        assert track(oid,Response(),db,customer)=={"status":"completed","shop":None,"dropoff":None,"driver":None,"updated_at":None}
        assert db.execute("SELECT 1 FROM delivery_tracking WHERE order_id=%s",(oid,)).fetchone() is None
