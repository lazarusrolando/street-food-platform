from contextlib import closing
from uuid import uuid4

import pytest
from fastapi import HTTPException, Request
from pydantic import ValidationError

from app.api.v1.vendors import create_vendor, driver_shops, my_vendors
from app.core.config import settings
from app.core.database import connect
from app.core.permissions import require_vendor_manager
from app.migrate import apply_migrations
from app.schemas.auth import RegisterRequest
from app.schemas.vendors import VendorCreate


@pytest.mark.parametrize("role", ["moderator", "admin"])
def test_public_signup_disallows_privileged_roles(role):
    with pytest.raises(ValidationError):
        RegisterRequest(email="fixture@example.com", display_name="Fixture",
                        password="a-long-test-password", platform_role=role)


def test_vendor_management_requires_platform_admin(tmp_path, monkeypatch):
    monkeypatch.setattr(settings, "database_url", "sqlite:///" + (tmp_path / "roles.sqlite3").as_posix())
    apply_migrations()
    shop, owner, admin = map(str, (uuid4(), uuid4(), uuid4()))
    with closing(connect()) as db:
        db.execute("INSERT INTO users(id, email, display_name, platform_role, password_hash) VALUES(%s,%s,%s,%s,%s)",
                   (owner, "owner-fixture@example.com", "Owner", "user", "fixture"))
        db.execute("INSERT INTO vendors(id, name, slug, vendor_type) VALUES(%s,%s,%s,%s)",
                   (shop, "Test stall", "test-stall", "stall"))
        db.execute("INSERT INTO vendor_users(vendor_id,user_id,role) VALUES(%s,%s,'owner')", (shop, owner))
        db.commit()
        for role in ("user", "moderator"):
            actor = {"id": owner, "platform_role": role}
            for check in (lambda: my_vendors(db, actor), lambda: require_vendor_manager(db, shop, actor),
                          lambda: create_vendor(VendorCreate(name="Fixture", vendor_type="stall"),
                                                Request({"type":"http","headers":[]}), db, actor)):
                with pytest.raises(HTTPException) as response:
                    check()
                assert response.value.status_code == 403
        platform_admin = {"id": admin, "platform_role": "admin"}
        assert str(my_vendors(db, platform_admin)[0].id) == shop
        require_vendor_manager(db, shop, platform_admin)
        assert driver_shops(db, {"id": owner, "platform_role": "user"}) == [{"id": shop, "name": "Test stall"}]
        assert driver_shops(db, platform_admin) == []
