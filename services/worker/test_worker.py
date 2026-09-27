import json
import sqlite3
import uuid

import pytest

import worker


class FakeResponse:
    def __enter__(self):
        return self

    def __exit__(self, *_args):
        return False

    def read(self):
        return b'{"data":[{"status":"ok"}]}'


@pytest.fixture()
def database_path(tmp_path):
    path = str(tmp_path / "worker-test.db")
    connection = sqlite3.connect(path)
    connection.executescript(
        """
        CREATE TABLE notifications (
            id TEXT PRIMARY KEY,
            user_id TEXT NOT NULL,
            title TEXT NOT NULL,
            body TEXT NOT NULL,
            data TEXT NOT NULL DEFAULT '{}',
            push_status TEXT NOT NULL DEFAULT 'pending',
            push_attempts INTEGER NOT NULL DEFAULT 0,
            last_push_error TEXT,
            created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
        );
        CREATE TABLE device_tokens (
            id TEXT PRIMARY KEY,
            user_id TEXT NOT NULL,
            token TEXT NOT NULL,
            is_active INTEGER NOT NULL DEFAULT 1
        );
        """
    )
    connection.commit()
    connection.close()
    return path


def _insert_pending_notification(path, notification_id, user_id, attempts=0, status="pending"):
    connection = sqlite3.connect(path)
    connection.execute(
        "INSERT INTO notifications (id, user_id, title, body, push_status, push_attempts) VALUES (?, ?, ?, ?, ?, ?)",
        (str(notification_id), str(user_id), "Vendor is open", "A vendor you saved says it is open now.", status, attempts),
    )
    connection.commit()
    connection.close()


def _insert_device(path, user_id, token, is_active=True):
    connection = sqlite3.connect(path)
    connection.execute(
        "INSERT INTO device_tokens (id, user_id, token, is_active) VALUES (?, ?, ?, ?)",
        (str(uuid.uuid4()), str(user_id), token, int(is_active)),
    )
    connection.commit()
    connection.close()


def test_expo_push_request_is_https_and_uses_json(monkeypatch):
    captured = {}

    def fake_urlopen(request, timeout):
        captured["url"] = request.full_url
        captured["headers"] = request.headers
        captured["body"] = json.loads(request.data)
        captured["timeout"] = timeout
        return FakeResponse()

    monkeypatch.setattr(worker.urllib.request, "urlopen", fake_urlopen)
    result = worker._send_push_messages([{"to": "ExpoPushToken[test]", "title": "Vendor is open"}])

    assert captured["url"].startswith("https://")
    assert captured["headers"]["Content-type"] == "application/json"
    assert captured["body"][0]["to"] == "ExpoPushToken[test]"
    assert captured["timeout"] == 12
    assert result == [{"status": "ok"}]


def test_dispatch_sends_push_and_marks_notification_sent(database_path, monkeypatch):
    notification_id = uuid.uuid4()
    user_id = uuid.uuid4()
    _insert_pending_notification(database_path, notification_id, user_id)
    _insert_device(database_path, user_id, "ExpoPushToken[device-1]")
    monkeypatch.setattr(worker, "_send_push_messages", lambda messages: [{"status": "ok"} for _ in messages])

    worker.dispatch_notification(database_path, notification_id)

    connection = sqlite3.connect(database_path)
    row = connection.execute(
        "SELECT push_status, push_attempts FROM notifications WHERE id = ?", (str(notification_id),)
    ).fetchone()
    connection.close()
    assert row == ("sent", 1)


def test_dispatch_without_devices_marks_notification_skipped(database_path):
    notification_id = uuid.uuid4()
    user_id = uuid.uuid4()
    _insert_pending_notification(database_path, notification_id, user_id)

    worker.dispatch_notification(database_path, notification_id)

    connection = sqlite3.connect(database_path)
    row = connection.execute(
        "SELECT push_status FROM notifications WHERE id = ?", (str(notification_id),)
    ).fetchone()
    connection.close()
    assert row == ("skipped",)


def test_dispatch_failure_keeps_notification_pending_until_max_attempts(database_path, monkeypatch):
    notification_id = uuid.uuid4()
    user_id = uuid.uuid4()
    _insert_pending_notification(database_path, notification_id, user_id)
    _insert_device(database_path, user_id, "ExpoPushToken[device-1]")

    def failing_send(_messages):
        raise TimeoutError("expo push unreachable")

    monkeypatch.setattr(worker, "_send_push_messages", failing_send)
    worker.dispatch_notification(database_path, notification_id)

    connection = sqlite3.connect(database_path)
    status, attempts = connection.execute(
        "SELECT push_status, push_attempts FROM notifications WHERE id = ?", (str(notification_id),)
    ).fetchone()
    connection.close()
    assert attempts == 1
    assert status == "pending"

    connection = sqlite3.connect(database_path)
    connection.execute(
        "UPDATE notifications SET push_attempts = ? WHERE id = ?", (worker.MAX_ATTEMPTS, str(notification_id))
    )
    connection.commit()
    connection.close()
    worker.dispatch_notification(database_path, notification_id)

    connection = sqlite3.connect(database_path)
    status = connection.execute(
        "SELECT push_status FROM notifications WHERE id = ?", (str(notification_id),)
    ).fetchone()
    connection.close()
    assert status == ("failed",)


def test_dispatch_ignores_notifications_that_are_not_pending(database_path):
    notification_id = uuid.uuid4()
    user_id = uuid.uuid4()
    _insert_pending_notification(database_path, notification_id, user_id, status="sent")

    worker.dispatch_notification(database_path, notification_id)

    connection = sqlite3.connect(database_path)
    status, attempts = connection.execute(
        "SELECT push_status, push_attempts FROM notifications WHERE id = ?", (str(notification_id),)
    ).fetchone()
    connection.close()
    assert (status, attempts) == ("sent", 0)


def test_pending_notification_ids_returns_oldest_pending(database_path):
    first = uuid.uuid4()
    second = uuid.uuid4()
    _insert_pending_notification(database_path, second, uuid.uuid4())
    _insert_pending_notification(database_path, first, uuid.uuid4())
    _insert_pending_notification(database_path, uuid.uuid4(), uuid.uuid4(), status="sent")

    assert worker.pending_notification_ids(database_path) == [second, first]


def test_worker_recovery_configuration():
    assert worker.QUEUE_KEY == "streetfood:notification-outbox"
    assert worker.MAX_ATTEMPTS == 3
