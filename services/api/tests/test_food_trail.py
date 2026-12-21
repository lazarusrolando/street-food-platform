from contextlib import closing
from decimal import Decimal
from urllib.parse import parse_qs, urlparse
from uuid import uuid4

from app.core.config import settings
from app.core.database import connect
from app.migrate import apply_migrations
from app.repositories.food_trail import make_trail


def test_food_trail_and_surprises(tmp_path, monkeypatch):
    monkeypatch.setattr(settings, "database_url", "sqlite:///" + (tmp_path / "trail.db").as_posix())
    apply_migrations()
    with closing(connect()) as db:
        def stall(name, offset, status, price, veg=True, available=True, location_type="fixed"):
            vendor_id = str(uuid4())
            db.execute("INSERT INTO vendors (id,name,slug,vendor_type) VALUES (%s,%s,%s,'stall')", (vendor_id,name,name))
            db.execute("INSERT INTO vendor_status (vendor_id,status) VALUES (%s,%s)", (vendor_id,status))
            db.execute("INSERT INTO vendor_locations (vendor_id,latitude,longitude,location_type) VALUES (%s,%s,%s,%s)",
                       (vendor_id,13.03 + offset,80.27,location_type))
            for suffix, amount, active in (("",price,available),(" sold out",2,False)):
                db.execute("INSERT INTO menu_items (id,vendor_id,name,price,is_vegetarian,is_available) VALUES (%s,%s,%s,%s,%s,%s)",
                           (str(uuid4()),vendor_id,name+suffix,amount,veg,active))
            return vendor_id

        a=stall("Dosa",0.001,"open",Decimal("40.25"))
        b=stall("Tea",0.002,"open",Decimal("23.75"))
        c=stall("Sundal",0.003,"open",Decimal("35.99"))
        d=stall("Fish",0.0005,"open",Decimal("30"),veg=False)
        stall("Closed",0.001,"closed",10)
        stall("Unavailable",0.001,"open",10,available=False)
        stall("Stale van",0.001,"open",10,location_type="live")
        stall("Far stall",0.1,"open",10)
        result = make_trail(db,13.03,80.27,2000,Decimal("100"),True,30)
        assert [s["vendor_id"] for s in result["stops"]] == [a,b,c]
        assert result["total"] == "99.99"
        assert {s["vendor_id"] for s in result["surprise_choices"]} == {a,b,c}
        url = urlparse(result["walking_url"])
        params = parse_qs(url.query)
        assert url.hostname == "www.google.com"
        assert params["travelmode"] == ["walking"]
        assert params["waypoints"] == ["13.032000,80.270000"]
        cheaper = make_trail(db,13.03,80.27,2000,Decimal("30"),False,30)
        assert len(cheaper["stops"]) == 1 and cheaper["walking_url"] is None
        assert {s["vendor_id"] for s in cheaper["surprise_choices"]} == {b,d}
        assert make_trail(db,13.03,80.27,2000,Decimal(1),True,30)["stops"] == []
