import threading
import time

from fastapi import HTTPException, Request, status
from redis import Redis
from redis.exceptions import RedisError

from app.core.config import settings

_INCREMENT_WITH_TTL = """
local count = redis.call('INCR', KEYS[1])
if count == 1 then redis.call('EXPIRE', KEYS[1], ARGV[1]) end
return count
"""
_local_windows: dict[str, tuple[int, float]] = {}
_local_lock = threading.Lock()


def _enforce_local_rate_limit(key: str, limit: int, window_seconds: int) -> int:
    now = time.monotonic()
    with _local_lock:
        count, expires_at = _local_windows.get(key, (0, now + window_seconds))
        if now >= expires_at:
            count, expires_at = 0, now + window_seconds
        count += 1
        _local_windows[key] = (count, expires_at)
        for stale_key, (_, stale_expiry) in list(_local_windows.items()):
            if now >= stale_expiry:
                _local_windows.pop(stale_key, None)
        return count


def enforce_rate_limit(request: Request, action: str, limit: int, window_seconds: int) -> None:
    client_host = request.client.host if request.client else "unknown"
    key = f"rate-limit:{action}:{client_host}"
    client = Redis.from_url(
        settings.redis_url,
        socket_connect_timeout=1,
        socket_timeout=1,
        decode_responses=True,
    )
    try:
        count = int(client.eval(_INCREMENT_WITH_TTL, 1, key, window_seconds))
    except RedisError as exc:
        if settings.app_env != "development":
            raise HTTPException(
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                detail={"code": "RATE_LIMIT_UNAVAILABLE", "message": "Authentication is temporarily unavailable"},
            ) from exc
        count = _enforce_local_rate_limit(key, limit, window_seconds)
    finally:
        client.close()

    if count > limit:
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail={"code": "RATE_LIMITED", "message": "Too many attempts. Try again later."},
            headers={"Retry-After": str(window_seconds)},
        )
