from decimal import Decimal

from app.repositories.discovery import search


class FakeResult:
    def __init__(self, rows):
        self._rows = rows

    def fetchall(self):
        return self._rows


class FakeConnection:
    def __init__(self, rows=None):
        self.query = ""
        self.params = ()
        self._rows = rows or []

    def execute(self, query, params):
        self.query = query
        self.params = params
        return FakeResult(self._rows)


def test_search_binds_all_query_values_without_user_sql_interpolation():
    connection = FakeConnection()
    search(connection, "masala dosa", 25, None, None, 30)

    assert connection.query.count("%s") == len(connection.params)
    assert connection.params == (
        30, "%masala dosa%", "%masala dosa%",
        None, None, None, None, None, None,
        30, "%masala dosa%", None, None, None, None, None, None,
    )
    assert "masala dosa" not in connection.query.lower()
    assert "similarity" not in connection.query.lower()
    assert "ST_DWithin" not in connection.query


def test_search_distance_computed_in_python_and_orders_by_distance():
    rows = [
        {"vendor_id": "v-far", "vendor_name": "Far Biryani", "latitude": 13.10,
         "longitude": 80.30, "menu_item_name": None},
        {"vendor_id": "v-near", "vendor_name": "Near Biryani", "latitude": 13.041,
         "longitude": 80.261, "menu_item_name": "Chicken biryani"},
    ]
    connection = FakeConnection(rows=rows)
    results = search(connection, "biryani", 10, 13.04, 80.26, 45)

    assert connection.query.count("%s") == len(connection.params)
    assert "ST_Distance" not in connection.query
    assert [item["vendor_id"] for item in results] == ["v-near", "v-far"]
    assert results[0]["distance_meters"] < results[1]["distance_meters"]


def test_search_without_location_keeps_results_sorted_then_limited():
    rows = [
        {"vendor_id": "v-1", "vendor_name": "Alpha Biryani", "latitude": None,
         "longitude": None, "menu_item_name": None},
        {"vendor_id": "v-2", "vendor_name": "Beta Biryani", "latitude": None,
         "longitude": None, "menu_item_name": "Biryani plate"},
    ]
    connection = FakeConnection(rows=rows)
    results = search(connection, "biryani", 1, None, None, 30)

    assert [item["vendor_id"] for item in results] == ["v-1"]
    assert results[0]["distance_meters"] is None


def test_search_filters_remain_parameterized_in_both_result_branches():
    connection = FakeConnection()
    search(connection, "dosa", 12, None, None, 30, Decimal("50"), "cart", "open")

    assert connection.query.count("%s") == len(connection.params)
    assert connection.params.count(Decimal("50")) == 4
    assert connection.params.count("cart") == 4
    assert connection.params.count("open") == 4
