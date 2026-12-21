import json
from io import BytesIO
from uuid import uuid4

import pytest
from fastapi import HTTPException
from pydantic import SecretStr

from app.api.v1 import delivery_tracking
from app.core import google_routes
from app.core.config import settings


def test_route_uses_shop_then_rider_and_ignores_inactive_orders(monkeypatch):
    shop = {"latitude": 13.01, "longitude": 80.24}
    rider = {"latitude": 13.03, "longitude": 80.25}
    drop = {"latitude": 13.05, "longitude": 80.26}
    trip = {"shop": shop, "driver": None, "dropoff": drop, "route_enabled": True}
    monkeypatch.setattr(delivery_tracking, "track", lambda *args: trip)
    monkeypatch.setattr(settings, "google_routes_api_key", SecretStr("test-only"))
    calls = []
    def fake_route(key, order_id, origin, destination):
        calls.append((order_id, origin, destination))
        return {"encoded_polyline": "fake", "duration_seconds": 240, "distance_meters": 3000}
    monkeypatch.setattr(delivery_tracking, "google_delivery_route", fake_route)
    order_id = uuid4()
    assert delivery_tracking.tracking_route(order_id, None, None, {})["from_rider"] is False
    trip["driver"] = rider
    assert delivery_tracking.tracking_route(order_id, None, None, {})["from_rider"] is True
    assert calls == [(order_id, shop, drop), (order_id, rider, drop)]
    trip.clear()
    trip["status"] = "completed"
    with pytest.raises(HTTPException) as err:
        delivery_tracking.tracking_route(order_id, None, None, {})
    assert err.value.status_code == 404
    assert len(calls) == 2


def test_route_google_payload_and_throttle(monkeypatch):
    calls = []
    clock = [100]
    monkeypatch.setattr(google_routes, "monotonic", lambda: clock[0])
    origin = {"latitude": 13.03, "longitude": 80.25}
    destination = {"latitude": 13.05, "longitude": 80.26}
    def fake_open(request, timeout):
        assert request.full_url == "https://routes.googleapis.com/directions/v2:computeRoutes"
        assert timeout == 5
        calls.append(json.loads(request.data))
        return BytesIO(b'{"routes":[{"polyline":{"encodedPolyline":"sample"},"duration":"80.5s","distanceMeters":600}]}')
    monkeypatch.setattr(google_routes, "urlopen", fake_open)
    order_id = uuid4()
    assert google_routes.google_delivery_route("fake", order_id, origin, destination) == {
        "encoded_polyline": "sample", "duration_seconds": 80, "distance_meters": 600
    }
    assert calls[0]["origin"]["location"]["latLng"] == origin
    assert calls[0]["destination"]["location"]["latLng"] == destination
    assert calls[0]["routingPreference"] == "TRAFFIC_UNAWARE"
    with pytest.raises(HTTPException) as err:
        google_routes.google_delivery_route("fake", order_id, origin, destination)
    assert err.value.status_code == 429 and len(calls) == 1
    clock[0] += 60
    google_routes.google_delivery_route("fake", order_id, origin, destination)
    assert len(calls) == 2
