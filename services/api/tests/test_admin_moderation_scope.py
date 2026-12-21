from uuid import uuid4

import pytest
from fastapi import HTTPException

from app.api.v1 import admin
from app.schemas.community import AccountStatusUpdate, ReportStatusUpdate


class NoWriteDatabase:
    def transaction(self):
        raise AssertionError("A denied operation touched the database")


def test_cannot_disable_the_account_in_use_even_when_sqlite_id_is_text():
    user_id = uuid4()
    with pytest.raises(HTTPException) as error:
        admin.update_user_active(user_id, AccountStatusUpdate(is_active=False), db=NoWriteDatabase(),
                                 user={"id": str(user_id), "platform_role": "admin"})
    assert error.value.status_code == 409
    assert error.value.detail["code"] == "CANNOT_DISABLE_SELF"


def test_non_staff_cannot_access_moderation():
    user = {"id": str(uuid4()), "platform_role": "user"}
    with pytest.raises(HTTPException) as error:
        admin.list_reports(report_status="open", limit=1, offset=0, db=None, user=user)
    assert error.value.status_code == 403
    with pytest.raises(HTTPException) as error:
        admin.update_report(uuid4(), ReportStatusUpdate(status="resolved"), db=NoWriteDatabase(), user=user)
    assert error.value.status_code == 403


def test_moderator_cannot_list_or_suspend_accounts_or_suspend_vendors():
    user = {"id": str(uuid4()), "platform_role": "moderator"}
    for operation in [
        lambda: admin.list_users(q=None, limit=1, offset=0, db=None, user=user),
        lambda: admin.update_user_active(uuid4(), AccountStatusUpdate(is_active=False), db=NoWriteDatabase(), user=user),
        lambda: admin.update_vendor_active(uuid4(), False, db=NoWriteDatabase(), user=user),
    ]:
        with pytest.raises(HTTPException) as error:
            operation()
        assert error.value.status_code == 403
