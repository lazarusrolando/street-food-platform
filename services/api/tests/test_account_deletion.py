from contextlib import closing
from datetime import UTC, datetime, timedelta
from uuid import uuid4

import pytest
from fastapi import HTTPException, Request

from app.api.v1.auth import delete_me
from app.core.config import settings
from app.core.database import connect
from app.core.security import hash_password
from app.migrate import apply_migrations
from app.repositories.auth import insert_refresh_token
from app.schemas.auth import DeleteAccountRequest


def test_password_required_and_deleted_vendor_account_removes_only_unmanaged_shop_locations(tmp_path, monkeypatch):
    monkeypatch.setattr(settings, "database_url", "sqlite:///" + (tmp_path / "account-deletion.sqlite3").as_posix())
    apply_migrations()
    retiring, co_owner, sole, shared, unrelated = (uuid4() for _ in range(5))
    token_id = uuid4()
    password = "isolated-test-password"
    request = Request({"type": "http", "headers": [], "client": ("127.0.0.1", 12345)})
    with closing(connect()) as db:
        for index, user_id in enumerate((retiring, co_owner)):
            db.execute("INSERT INTO users (id,email,display_name,password_hash) VALUES (%s,%s,%s,%s)",
                       (user_id, f"fixture-{index}@example.com", "Fixture",
                        hash_password(password) if user_id == retiring else "not-used"))
        for index, vendor_id in enumerate((sole, shared, unrelated)):
            db.execute("INSERT INTO vendors (id,name,slug,vendor_type) VALUES (%s,%s,%s,'stall')",
                       (vendor_id, "Fixture shop", f"shop-{index}"))
            db.execute("INSERT INTO vendor_locations (id,vendor_id,location_type,latitude,longitude) "
                       "VALUES (%s,%s,'live',13.08,80.27)", (uuid4(), vendor_id))
        for vendor_id, user_id in ((sole, retiring), (shared, retiring), (shared, co_owner), (unrelated, co_owner)):
            db.execute("INSERT INTO vendor_users (vendor_id,user_id) VALUES (%s,%s)", (vendor_id, user_id))
        insert_refresh_token(db, token_id, uuid4(), retiring, "isolated-fixture-token", datetime.now(UTC) + timedelta(days=1))
        db.commit()

        with pytest.raises(HTTPException) as rejected:
            delete_me(DeleteAccountRequest(password="wrong-password"), request, db, {"id": retiring})
        assert rejected.value.status_code == 401
        assert db.execute("SELECT is_active FROM users WHERE id=%s", (retiring,)).fetchone()["is_active"]

        assert delete_me(DeleteAccountRequest(password=password), request, db, {"id": retiring}).status_code == 204

    with closing(connect()) as db:
        account = db.execute("SELECT email,password_hash,is_active FROM users WHERE id=%s", (retiring,)).fetchone()
        assert account == {"email": f"deleted+{retiring}@privacy.invalid", "password_hash": None, "is_active": 0}
        assert db.execute("SELECT revoked_at FROM refresh_tokens WHERE id=%s", (token_id,)).fetchone()["revoked_at"]
        assert db.execute("SELECT COUNT(*) AS qty FROM vendor_users WHERE user_id=%s", (retiring,)).fetchone()["qty"] == 0
        for vendor_id, remains_active in ((sole, False), (shared, True), (unrelated, True)):
            assert bool(db.execute("SELECT is_active FROM vendors WHERE id=%s", (vendor_id,)).fetchone()["is_active"]) == remains_active
            assert bool(db.execute("SELECT 1 FROM vendor_locations WHERE vendor_id=%s", (vendor_id,)).fetchone()) == remains_active
        assert db.execute("SELECT is_active FROM users WHERE id=%s", (co_owner,)).fetchone()["is_active"]