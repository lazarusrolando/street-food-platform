"""Admin shop-address lookup through Google Places. Nothing is persisted."""
import json
import math
from urllib.error import HTTPError, URLError
from urllib.request import HTTPRedirectHandler, Request, build_opener

from fastapi import HTTPException

_URL = "https://places.googleapis.com/v1/places:searchText"
_FIELDS = "places.id,places.displayName,places.formattedAddress,places.location"


class _NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        return None


_open = build_opener(_NoRedirect()).open


def google_shop_places(key: str, query: str, language: str) -> list[dict]:
    request = Request(_URL, method="POST", headers={
        "Content-Type": "application/json",
        "X-Goog-Api-Key": key,
        "X-Goog-FieldMask": _FIELDS,
    }, data=json.dumps({
        "textQuery": query, "languageCode": language, "regionCode": "IN", "pageSize": 5,
    }).encode("utf-8"))

    try:
        with _open(request, timeout=6) as response:
            raw = response.read(65537)
        if len(raw) > 65536:
            raise ValueError("Oversized Places response")
        places = json.loads(raw).get("places", [])
        if not isinstance(places, list):
            raise ValueError("Invalid Places response")
        results = []
        for place in places[:5]:
            if not isinstance(place, dict):
                continue
            location = place.get("location")
            if not isinstance(location, dict):
                continue
            lat, lng = location.get("latitude"), location.get("longitude")
            if (type(lat) not in (float, int) or type(lng) not in (float, int) or
                    not (-90 <= lat <= 90 and -180 <= lng <= 180) or
                    not (math.isfinite(lat) and math.isfinite(lng))):
                continue
            identity = place.get("id")
            name = place.get("displayName")
            name = name.get("text") if isinstance(name, dict) else None
            address = place.get("formattedAddress")
            address = address[:300] if isinstance(address, str) else ""
            if not isinstance(identity, str) or not identity or not (name or address):
                continue
            results.append({"id": identity[:256], "name": name[:160] if isinstance(name, str) and name else address,
                            "address": address, "latitude": lat, "longitude": lng})
        return results
    except HTTPError as exc:
        if exc.code == 429:
            raise HTTPException(429, "Shop search limit reached.", headers={"Retry-After": "60"}) from None
        raise HTTPException(503, "Shop address search is temporarily unavailable.") from None
    except (URLError, OSError, ValueError, TypeError, AttributeError):
        raise HTTPException(503, "Shop address search is temporarily unavailable.") from None
