"""On-demand Google road directions, with no route or GPS data persisted here."""
import json
import re
from collections import deque
from threading import Lock
from time import monotonic
from urllib.error import HTTPError, URLError
from urllib.request import Request, urlopen

from fastapi import HTTPException

_URL = "https://routes.googleapis.com/directions/v2:computeRoutes"
_FIELDS = "routes.duration,routes.distanceMeters,routes.polyline.encodedPolyline"
_MIN_INTERVAL = 45
_MAX_PER_MINUTE = 20
_lock = Lock()
_requests = deque()
_last_order = {}


def _reserve(order_id):
    now = monotonic()
    with _lock:
        while _requests and now - _requests[0][0] >= 60:
            timestamp, expired_order = _requests.popleft()
            if _last_order.get(expired_order) == timestamp:
                _last_order.pop(expired_order, None)
        elapsed = now - _last_order.get(order_id, float("-inf"))
        if elapsed < _MIN_INTERVAL or len(_requests) >= _MAX_PER_MINUTE:
            raise HTTPException(429, "Route refresh limit reached.", headers={"Retry-After": "60"})
        _requests.append((now, order_id))
        _last_order[order_id] = now


def google_delivery_route(key, order_id, origin, destination):
    _reserve(order_id)

    def waypoint(point):
        return {"location": {"latLng": {
            "latitude": point["latitude"], "longitude": point["longitude"],
        }}}

    request = Request(_URL, method="POST", headers={
        "Content-Type": "application/json",
        "X-Goog-Api-Key": key,
        "X-Goog-FieldMask": _FIELDS,
    }, data=json.dumps({
        "origin": waypoint(origin), "destination": waypoint(destination),
        "travelMode": "DRIVE", "routingPreference": "TRAFFIC_UNAWARE",
        "polylineQuality": "OVERVIEW",
    }).encode("utf-8"))

    try:
        with urlopen(request, timeout=5) as response:
            data = json.loads(response.read(262145))
        route = next(iter(data.get("routes", [])), None)
        if route is None:
            return None
        line = route["polyline"]["encodedPolyline"]
        duration = re.fullmatch(r"(\d+)(?:\.\d+)?s", route["duration"])
        distance = route["distanceMeters"]
        if not (isinstance(line, str) and 0 < len(line) <= 50000 and duration and
                isinstance(distance, int) and distance >= 0):
            raise ValueError("Invalid route")
        return {"encoded_polyline": line, "duration_seconds": int(duration[1]), "distance_meters": distance}
    except (HTTPError, URLError, OSError, ValueError, KeyError, TypeError, AttributeError):
        # Never return upstream errors: they may expose request information.
        raise HTTPException(503, "Google road directions are temporarily unavailable.") from None
