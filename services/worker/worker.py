import json
import logging
import os
import sqlite3
import time
import urllib.error
import urllib.request
import uuid
from pathlib import Path

from redis import Redis

QUEUE_KEY = "streetfood:notification-outbox"
EXPO_PUSH_URL = "https://exp.host/--/api/v2/push/send"
MAX_ATTEMPTS = 3
logger = logging.getLogger("streetfood.worker")


def _send_push_messages(messages: list[dict]) -> list[dict]:
    headers = {"Accept": "application/json", "Content-Type": "application/json", "Accept-Encoding": "gzip, deflate"}
    access_token = os.getenv("EXPO_PUSH_ACCESS_TOKEN")
    if access_token:
        headers["Authorization"] = f"Bearer {access_token}"
    request = urllib.request.Request(
        EXPO_PUSH_URL,
        data=json.dumps(messages, separators=(",", ":")).encode("utf-8"),
        headers=headers,
        method="POST",
    )
    with urllib.request.urlopen(request, timeout=12) as response:
        payload = json.loads(response.read().decode("utf-8"))
    result = payload.get("data", [])
    return result if isinstance(result, list) else [result]


def dispatch_notification(database_path: str, notification_id: uuid.UUID) -> None:
    connection = sqlite3.connect(database_path, timeout=30)
    try:
        notification = connection.execute(
            """
            UPDATE notifications SET push_status = 'sending', push_attempts = push_attempts + 1
            WHERE id = ? AND push_status = 'pending'
            RETURNING id, user_id, title, body, data, push_attempts
            """,
            (str(notification_id),),
        ).fetchone()
        if notification is None:
            connection.commit()
            return
        devices = connection.execute(
            "SELECT id, token FROM device_tokens WHERE user_id = ? AND is_active = TRUE",
            (notification[1],),
        ).fetchall()
        if not devices:
            connection.execute(
                "UPDATE notifications SET push_status = 'skipped' WHERE id = ?",
                (str(notification_id),),
            )
            connection.commit()
            return

        messages = [
            {
                "to": device[1],
                "title": notification[2],
                "body": notification[3],
                "data": notification[4],
                "sound": "default",
                "channelId": "vendor-updates",
            }
            for device in devices
        ]
        try:
            tickets = _send_push_messages(messages)
            accepted = 0
            errors: list[str] = []
            for device, ticket in zip(devices, tickets, strict=False):
                if ticket.get("status") == "ok":
                    accepted += 1
                else:
                    error = ticket.get("details", {}).get("error", "Push delivery rejected")
                    errors.append(str(error))
                    if error == "DeviceNotRegistered":
                        connection.execute("UPDATE device_tokens SET is_active = FALSE WHERE id = ?", (device[0],))
            next_status = "sent" if accepted else "failed" if notification[5] >= MAX_ATTEMPTS else "pending"
            connection.execute(
                "UPDATE notifications SET push_status = ?, last_push_error = ? WHERE id = ?",
                (next_status, "; ".join(errors)[:500] or None, str(notification_id)),
            )
            logger.info("notification processed id=%s devices=%s accepted=%s status=%s", notification_id, len(devices), accepted, next_status)
        except (urllib.error.URLError, TimeoutError, json.JSONDecodeError, OSError) as exc:
            next_status = "failed" if notification[5] >= MAX_ATTEMPTS else "pending"
            connection.execute(
                "UPDATE notifications SET push_status = ?, last_push_error = ? WHERE id = ?",
                (next_status, type(exc).__name__, str(notification_id)),
            )
            logger.warning("notification transport failed id=%s status=%s", notification_id, next_status)
        connection.commit()
    except Exception:
        connection.rollback()
        raise
    finally:
        connection.close()


def pending_notification_ids(database_path: str, limit: int = 100) -> list[uuid.UUID]:
    connection = sqlite3.connect(database_path, timeout=30)
    try:
        rows = connection.execute(
            "SELECT id FROM notifications WHERE push_status = 'pending' ORDER BY created_at LIMIT ?",
            (limit,),
        ).fetchall()
    finally:
        connection.close()
    return [uuid.UUID(row[0]) for row in rows]


def database_file_path() -> str:
    raw_path = os.getenv("DATABASE_URL", "sqlite:///streetfood.db").removeprefix("sqlite:///")
    if raw_path == ":memory:":
        raise SystemExit("The notification worker cannot run against an in-memory database")
    path = Path(raw_path)
    if not path.is_absolute():
        # Match the API connection factory: relative paths resolve against the repository root.
        path = Path(__file__).resolve().parents[2] / path
    if not path.is_file():
        raise SystemExit(
            f"Notification database not found: {path}. Run 'python -m app.migrate' in services/api first."
        )
    return str(path)


def run() -> None:
    database_path = database_file_path()
    redis = Redis.from_url(os.getenv("REDIS_URL", "redis://localhost:6379/0"), decode_responses=True)
    logger.info("notification worker started (sqlite: %s)", database_path)
    while True:
        try:
            item = redis.brpop(QUEUE_KEY, timeout=10)
            notification_ids = [uuid.UUID(item[1])] if item else pending_notification_ids(database_path)
            for notification_id in notification_ids:
                dispatch_notification(database_path, notification_id)
        except Exception as exc:
            logger.exception("worker loop failed (%s)", type(exc).__name__)
            time.sleep(3)


if __name__ == "__main__":
    logging.basicConfig(level=os.getenv("LOG_LEVEL", "INFO"), format="%(asctime)s %(levelname)s %(name)s %(message)s")
    run()
