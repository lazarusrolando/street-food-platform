"""Read-only food trails from public stall locations and currently available menus."""
from decimal import Decimal
from itertools import permutations
from urllib.parse import urlencode

from app.repositories.locations import _distance_meters, nearby_vendors


def make_trail(db, latitude, longitude, radius, budget, vegetarian, stale_minutes):
    nearby = nearby_vendors(db, latitude, longitude, radius, stale_minutes, 50)
    vendors = {row["id"]: row for row in nearby if row["status"] == "open"}
    vendors = dict(list(vendors.items())[:20])
    if not vendors:
        return {"stops": [], "surprise_choices": [], "total": "0.00", "walking_url": None}

    slots = ", ".join("%s" for _ in vendors)
    rows = db.execute(
        f"""
        WITH candidates AS (
            SELECT i.id, i.vendor_id, i.name, i.price, i.is_vegetarian,
                   ROW_NUMBER() OVER (PARTITION BY i.vendor_id
                       ORDER BY CAST(i.price AS REAL), i.is_house_special DESC, i.id) AS pick
            FROM menu_items i WHERE i.vendor_id IN ({slots})
              AND i.is_available = TRUE AND i.currency = 'INR' AND i.price <= %s
              AND (%s = FALSE OR i.is_vegetarian = TRUE)
        )
        SELECT id, vendor_id, name, price, is_vegetarian FROM candidates WHERE pick = 1
        """, (*vendors, budget, vegetarian)
    ).fetchall()

    items = []
    for row in rows:
        vendor = vendors[row["vendor_id"]]
        price = Decimal(str(row["price"]))
        if not 0 <= price <= budget:
            continue
        items.append({"vendor_id": row["vendor_id"], "item_id": row["id"],
                      "vendor_name": vendor["name"], "item_name": row["name"],
                      "price": str(price.quantize(Decimal(".01"))),
                      "latitude": vendor["latitude"], "longitude": vendor["longitude"],
                      "distance_meters": round(vendor["distance_meters"]),
                      "vegetarian": bool(row["is_vegetarian"])})
    items.sort(key=lambda item: (item["distance_meters"], item["vendor_id"]))
    prices = [Decimal(item["price"]) for item in items]
    legs = [[_distance_meters(a["latitude"], a["longitude"], b["latitude"], b["longitude"])
             for b in items] for a in items]
    # Prioritize more distinct stalls within budget, then the shorter straight-line itinerary.
    route, total = (), Decimal(0)
    for count in range(min(3, len(items)), 0, -1):
        best = None
        for order in permutations(range(len(items)), count):
            cost = sum((prices[i] for i in order), Decimal(0))
            if cost > budget:
                continue
            length = items[order[0]]["distance_meters"] + sum(legs[a][b] for a, b in zip(order, order[1:]))
            score = (length, cost, order)
            if best is None or score < best:
                best = score
        if best is not None:
            _, total, route = best
            break
    stops = [items[i] for i in route]
    walking_url = None
    if len(stops) >= 2:
        points = [f"{s['latitude']:.6f},{s['longitude']:.6f}" for s in stops]
        params = {"api": 1, "origin": points[0], "destination": points[-1], "travelmode": "walking"}
        if len(points) > 2:
            params["waypoints"] = "|".join(points[1:-1])
        walking_url = "https://www.google.com/maps/dir/?" + urlencode(params)
    return {"stops": stops, "surprise_choices": items[:12], "total": f"{total:.2f}", "walking_url": walking_url}
