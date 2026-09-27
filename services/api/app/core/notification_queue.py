import uuid

from redis import Redis
from redis.exceptions import RedisError

from app.core.config import settings

QUEUE_KEY = "streetfood:notification-outbox"


def enqueue_notifications(notification_ids: list[uuid.UUID]) -> None:
    if not notification_ids:
        return
    client = Redis.from_url(settings.redis_url, socket_connect_timeout=1, socket_timeout=1)
    try:
        client.lpush(QUEUE_KEY, *(str(notification_id) for notification_id in notification_ids))
    except RedisError:
        # Notifications remain in the SQLite outbox; the worker recovers pending rows.
        return
    finally:
        client.close()

