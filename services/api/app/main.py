from contextlib import asynccontextmanager

from fastapi import FastAPI, HTTPException, status
from fastapi.middleware.cors import CORSMiddleware
from redis import Redis
from redis.exceptions import RedisError
import sqlite3

from app.api.v1.auth import router as auth_router
from app.api.v1.admin import router as admin_router
from app.api.v1.community import router as community_router
from app.api.v1.discovery import router as discovery_router
from app.api.v1.fresh_batches import router as fresh_batches_router
from app.api.v1.locations import router as locations_router
from app.api.v1.notifications import router as notifications_router
from app.api.v1.delivery_tracking import router as delivery_tracking_router
from app.api.v1.orders import router as orders_router
from app.api.v1.checkout_offers import router as checkout_offers_router
from app.api.v1.vendors import router as vendors_router
from app.core.config import settings
from app.core.database import connect


@asynccontextmanager
async def lifespan(_: FastAPI):
    yield


app = FastAPI(title=settings.app_name, version="0.1.0", lifespan=lifespan)
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origin_list,
    allow_origin_regex=(
        r"https?://(?:localhost|127\.0\.0\.1|10(?:\.\d{1,3}){3}|"
        r"172\.(?:1[6-9]|2\d|3[01])(?:\.\d{1,3}){2}|"
        r"192\.168(?:\.\d{1,3}){2})(?::(?:5173|5174|5175|8081|8082))?"
        if settings.app_env == "development"
        else None
    ),
    allow_credentials=True,
    allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allow_headers=["Authorization", "Content-Type", "X-Request-ID"],
)
app.include_router(auth_router, prefix=settings.api_v1_prefix)
app.include_router(locations_router, prefix=settings.api_v1_prefix)
app.include_router(notifications_router, prefix=settings.api_v1_prefix)
app.include_router(orders_router, prefix=settings.api_v1_prefix)
app.include_router(checkout_offers_router, prefix=settings.api_v1_prefix)
app.include_router(delivery_tracking_router, prefix=settings.api_v1_prefix)
app.include_router(discovery_router, prefix=settings.api_v1_prefix)
app.include_router(fresh_batches_router, prefix=settings.api_v1_prefix)
app.include_router(community_router, prefix=settings.api_v1_prefix)
app.include_router(admin_router, prefix=settings.api_v1_prefix)
app.include_router(vendors_router, prefix=settings.api_v1_prefix)


@app.get("/", tags=["health"])
def root() -> dict[str, str]:
    return {
        "service": settings.app_name,
        "status": "ok",
        "docs": "/docs",
        "health": "/health",
        "ready": "/ready",
    }


@app.get("/health", tags=["health"])
def health() -> dict[str, str]:
    return {"status": "ok"}


@app.get("/ready", tags=["health"])
def readiness() -> dict[str, str]:
    try:
        with connect() as connection:
            connection.execute("SELECT 1")
        redis_client = Redis.from_url(settings.redis_url, socket_connect_timeout=1)
        try:
            try:
                redis_client.ping()
            except (RedisError, TimeoutError):
                if settings.app_env != "development":
                    raise
        finally:
            redis_client.close()
    except (sqlite3.Error, OSError, ConnectionError, RedisError) as exc:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail={"code": "DEPENDENCY_UNAVAILABLE", "message": "A required service is unavailable"},
        ) from exc

    return {"status": "ready"}

