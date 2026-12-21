from contextlib import closing
from uuid import UUID, uuid4

from fastapi import HTTPException
import pytest

from app.api.v1 import locations, notifications
from app.core.config import settings
from app.core.database import connect
from app.migrate import apply_migrations
from app.schemas.locations import VendorAvailabilityUpdate
from app.schemas.notifications import NotificationPreferencesUpdate


def test_saved_vendor_notification_round_trip_and_preferences(tmp_path, monkeypatch):
    monkeypatch.setattr(settings, "database_url", "sqlite:///" + (tmp_path / "notifications.sqlite3").as_posix())
    monkeypatch.setattr(locations, "enqueue_notifications", lambda _: None)
    apply_migrations()
    vendor, admin, customer, muted = [uuid4() for _ in range(4)]
    with closing(connect()) as db:
        for index, user_id in enumerate((admin, customer, muted)):
            db.execute(
                "INSERT INTO users (id, email, display_name, platform_role, password_hash) VALUES (%s,%s,%s,%s,%s)",
                (user_id, f"inbox-{index}@example.com", "Fixture", "admin" if index == 0 else "user", "unused"),
            )
        db.execute("INSERT INTO vendors (id,name,slug,vendor_type) VALUES (%s,%s,%s,%s)",
                   (vendor, "Sample stall", "sample-stall", "stall"))
        for user_id in (customer, muted):
            db.execute("INSERT INTO favorites (user_id,vendor_id) VALUES (%s,%s)", (user_id, vendor))
        db.commit()

        reader = {"id": customer}
        muted_user = {"id": muted}
        assert notifications.get_preferences(db, reader).model_dump() == {
            "vendor_updates": True, "favorites": True, "promotions": False, "system": True,
        }
        first = notifications.update_preferences(NotificationPreferencesUpdate(favorites=False), db, muted_user)
        assert first.favorites is False and first.vendor_updates is True
        second = notifications.update_preferences(NotificationPreferencesUpdate(promotions=True), db, muted_user)
        assert second.favorites is False and second.promotions is True

        actor = {"id": admin, "platform_role": "admin"}
        locations.update_vendor_status(vendor, VendorAvailabilityUpdate(status="open"), db, actor)
        locations.update_vendor_status(vendor, VendorAvailabilityUpdate(status="open"), db, actor)
        entries = notifications.list_notifications(50, 0, db, reader)
        assert len(entries) == 1
        entry = entries[0]
        assert entry.data == {"vendor_id": str(vendor)}
        assert entry.created_at.utcoffset().total_seconds() == 0
        assert entry.read_at is None
        assert notifications.list_notifications(50, 0, db, muted_user) == []
        with pytest.raises(HTTPException) as error:
            notifications.mark_notification_read(entry.id, db, muted_user)
        assert error.value.status_code == 404
        assert notifications.mark_notification_read(entry.id, db, reader).status_code == 204
        db.commit()
        updated = notifications.list_notifications(50, 0, db, reader)[0]
        assert updated.read_at is not None and updated.read_at.utcoffset().total_seconds() == 0

        # Legacy bad JSON still leaves the inbox item visible.
        db.execute("UPDATE notifications SET data = 'not-json' WHERE id = %s", (entry.id,))
        assert notifications.list_notifications(50, 0, db, reader)[0].data == {}

    with closing(connect()) as verify:
        assert not notifications.get_preferences(verify, {"id": muted}).favorites
        assert notifications.list_notifications(50, 0, verify, {"id": customer})[0].read_at is not None
