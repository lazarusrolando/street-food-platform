import asyncio
import io
import json
import os
from contextlib import closing
from uuid import uuid4

import pytest
from types import SimpleNamespace
from pydantic import SecretStr

from app.api.v1 import vendors
from app.core import google_places
from app.core.config import settings
from app.core.database import connect
from app.core.security import create_access_token
from app.main import app
from app.migrate import apply_migrations

PATH = "/api/v1/vendors/place-search"
QUERY = "Chennai Central railway station"


class LocalClient:
    """Minimal ASGI request adapter; no added HTTP client dependency."""
    def post(self, path, json, headers=None):
        body = __import__("json").dumps(json).encode()
        req_headers = [(b"content-type", b"application/json"), (b"content-length", str(len(body)).encode())]
        req_headers.extend((k.lower().encode(), v.encode()) for k, v in (headers or {}).items())
        scope = {"type": "http", "asgi": {"version": "3.0"}, "method": "POST", "http_version": "1.1",
                 "scheme": "http", "path": path, "root_path": "", "query_string": b"",
                 "headers": req_headers, "server": ("testserver", 80), "client": ("127.0.0.1", 41000)}
        sent = []
        async def run():
            async def receive():
                return {"type": "http.request", "body": body, "more_body": False}
            async def send(message):
                sent.append(message)
            await app(scope, receive, send)
        asyncio.run(run())
        status = next(m["status"] for m in sent if m["type"] == "http.response.start")
        text = b"".join(m.get("body", b"") for m in sent if m["type"] == "http.response.body").decode()
        return SimpleNamespace(status_code=status, text=text, json=lambda: __import__("json").loads(text))


@pytest.fixture
def search_client(tmp_path, monkeypatch):
    monkeypatch.setattr(settings, "database_url", "sqlite:///" + (tmp_path / "places.sqlite3").as_posix())
    apply_migrations()
    ids = {"admin": uuid4(), "user": uuid4()}
    with closing(connect()) as db:
        for role, user in ids.items():
            db.execute("INSERT INTO users(id,email,display_name,platform_role,password_hash) VALUES(%s,%s,%s,%s,%s)",
                       (user, f"{role}-fixture@example.com", role, role, "fixture"))
        db.commit()
    headers = {role: {"Authorization": "Bearer " + create_access_token(user)[0]} for role, user in ids.items()}
    return LocalClient(), headers


def test_search_requires_real_admin(search_client, monkeypatch):
    client, headers = search_client
    monkeypatch.setattr(settings, "google_routes_api_key", SecretStr("fixture-key"))
    monkeypatch.setattr(vendors, "enforce_rate_limit", lambda *_a, **_kw: None)
    calls = []
    monkeypatch.setattr(vendors, "google_shop_places", lambda *args: calls.append(args) or [])
    assert client.post(PATH, json={"query": QUERY}).status_code == 401
    assert client.post(PATH, json={"query": QUERY}, headers=headers["user"]).status_code == 403
    assert client.post(PATH, json={"query": "   "}, headers=headers["admin"]).status_code == 422
    assert client.post(PATH, json={"query": QUERY, "language": "fr"}, headers=headers["admin"]).status_code == 422
    assert not calls
    good = client.post(PATH, json={"query": " " + QUERY + " ", "language": "ta"}, headers=headers["admin"])
    assert good.json() == {"places": []}
    assert calls == [("fixture-key", QUERY, "ta")]
    assert "fixture-key" not in good.text


def test_places_filters_upstream_payload(monkeypatch):
    def fake_open(req, timeout):
        assert req.full_url == "https://places.googleapis.com/v1/places:searchText"
        assert req.get_header("X-goog-api-key") == "fixture-key"
        assert "fixture-key" not in req.full_url
        assert timeout == 6
        assert json.loads(req.data) == {"textQuery": QUERY, "languageCode": "ta", "regionCode": "IN", "pageSize": 5}
        return io.BytesIO(json.dumps({"places": [
            {"id": "invalid", "location": {"latitude": 91, "longitude": 80}},
            {"id": "test", "location": {"latitude": 13.08, "longitude": 80.28},
             "displayName": {"text": "Central"}, "formattedAddress": "Chennai", "unused": "hidden"}
        ]}).encode())
    monkeypatch.setattr(google_places, "_open", fake_open)
    assert google_places.google_shop_places("fixture-key", QUERY, "ta") == [
        {"id": "test", "name": "Central", "address": "Chennai", "latitude": 13.08, "longitude": 80.28}]


@pytest.mark.skipif(os.environ.get("RUN_LIVE_GOOGLE_SHOP_SEARCH") != "1", reason="Opt-in live Google request")
def test_live_places_with_disposable_admin(search_client):
    client, headers = search_client
    response = client.post(PATH, json={"query": QUERY}, headers=headers["admin"])
    assert response.status_code == 200
    results = response.json()["places"]
    assert results and any("chennai" in p["address"].lower() for p in results)
    assert all(12.9 <= p["latitude"] <= 13.3 and 80.1 <= p["longitude"] <= 80.4 for p in results)
    assert settings.google_routes_api_key.get_secret_value() not in response.text
