from concurrent.futures import ThreadPoolExecutor
from contextlib import closing
from uuid import uuid4

from fastapi import HTTPException
import pytest

from app.api.v1.fresh_batches import batches, FollowUpdate, get_follow, publish, set_follow, sold_out
from app.api.v1.notifications import list_notifications, mark_notification_read, update_preferences
from app.schemas.notifications import NotificationPreferencesUpdate
from app.core.config import settings
from app.core.database import connect
from app.migrate import apply_migrations


def test_fresh_batch_lifecycle_and_private_inbox(tmp_path, monkeypatch):
    monkeypatch.setattr(settings, "database_url", "sqlite:///" + (tmp_path / "batches.db").as_posix())
    apply_migrations()
    apply_migrations()
    admin, customer, muted, stranger, save_only = [
        {"id": uuid4(), "platform_role": role} for role in ("admin", "user", "user", "user", "user")
    ]
    shop, other, dish, wrong, unavailable = (uuid4() for _ in range(5))
    with closing(connect()) as db, db:
        for actor in (admin, customer, muted, stranger, save_only):
            db.execute("INSERT INTO users(id,email,display_name,password_hash,platform_role) VALUES(%s,%s,'Fixture','unused',%s)",
                       (actor["id"], f"{actor['id']}@example.com", actor["platform_role"]))
        for vendor in (shop, other):
            db.execute("INSERT INTO vendors(id,name,slug,vendor_type) VALUES(%s,'Test Stall',%s,'stall')", (vendor, str(vendor)))
        for vendor, item, available in [(shop, dish, True), (other, wrong, True), (shop, unavailable, False)]:
            db.execute("INSERT INTO menu_items(id,vendor_id,name,price,is_available) VALUES(%s,%s,'Test Bajji',25,%s)", (item, vendor, available))
        db.execute("INSERT INTO favorites(user_id,vendor_id) VALUES(%s,%s)", (save_only["id"], shop))
        db.execute("INSERT INTO notification_preferences(user_id,vendor_updates) VALUES(%s,FALSE)", (muted["id"],))
    with closing(connect()) as db:
        def inbox(actor):
            return list_notifications(50, 0, db, actor)
        def expect(code, action):
            with pytest.raises(HTTPException) as err:
                action()
            assert err.value.status_code == code

        for actor in (customer, muted):
            assert set_follow(shop, FollowUpdate(following=True), db, actor) == {"following": True}
        assert not get_follow(shop, db, stranger)["following"]
        assert get_follow(shop, db, customer)["following"]
        expect(403, lambda: publish(shop, dish, db, customer))
        expect(404, lambda: publish(shop, wrong, db, admin))
        expect(409, lambda: publish(shop, unavailable, db, admin))

        def concurrent_publish(_):
            with closing(connect()) as separate:
                return publish(shop, dish, separate, admin)
        with ThreadPoolExecutor(max_workers=3) as workers:
            copies = list(workers.map(concurrent_publish, range(3)))
        first = copies[0]
        assert copies == [first, first, first]
        assert first["expires_at"] - first["published_at"] == 1800
        assert batches(shop, db) == [first]
        entries = inbox(customer)
        assert len(entries) == 1 and entries[0].data["kind"] == "fresh_batch"
        assert entries[0].data["item_name"] == "Test Bajji"
        assert not inbox(stranger) and not inbox(save_only) and not inbox(muted)
        assert db.execute("SELECT push_status FROM notifications WHERE id=%s", (entries[0].id,)).fetchone()["push_status"] == "skipped"
        expect(404, lambda: mark_notification_read(entries[0].id, db, stranger))
        assert mark_notification_read(entries[0].id, db, customer).status_code == 204
        db.commit()
        assert inbox(customer)[0].read_at
        with closing(connect()) as second_client:
            assert list_notifications(50, 0, second_client, customer)[0].read_at
            update_preferences(NotificationPreferencesUpdate(vendor_updates=False), second_client, customer)
            assert not inbox(customer)
            update_preferences(NotificationPreferencesUpdate(vendor_updates=True), db, customer)
            assert list_notifications(50, 0, second_client, customer)[0].read_at
        expect(403, lambda: sold_out(shop, first["id"], db, customer))
        expect(404, lambda: sold_out(other, first["id"], db, admin))
        assert sold_out(shop, first["id"], db, admin).status_code == 204
        assert not inbox(customer) and not batches(shop, db)

        second = publish(shop, dish, db, admin)
        assert second["id"] != first["id"]
        sold_out(shop, first["id"], db, admin)
        assert batches(shop, db) == [second]
        set_follow(shop, FollowUpdate(following=False), db, customer)
        assert not inbox(customer)
        set_follow(shop, FollowUpdate(following=True), db, customer)
        with db:
            db.execute("UPDATE fresh_batches SET published_at=unixepoch()-1801,expires_at=unixepoch()-1 WHERE id=%s", (second["id"],))
        assert not batches(shop, db) and not inbox(customer)
        third = publish(shop, dish, db, admin)
        with db:
            db.execute("UPDATE menu_items SET is_available=FALSE WHERE id=%s", (dish,))
            db.execute("UPDATE menu_items SET is_available=TRUE WHERE id=%s", (dish,))
        assert not batches(shop, db) and not inbox(customer)
        assert third["id"] != second["id"]
