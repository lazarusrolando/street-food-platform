import sqlite3

conn = sqlite3.connect('C:/Users/lazar/street-food-platform/streetfood.db')

# Check how SQLite compares these formats
order_ts = '2026-11-27 18:26:37'
window_ts = '2026-11-27T18:13:18.961522'

# Test comparison
result = conn.execute("SELECT ? >= ?", (order_ts, window_ts)).fetchone()
print(f"'{order_ts}' >= '{window_ts}': {result[0]}")

# Test with normalized formats
result2 = conn.execute("SELECT ? >= ?", (order_ts.replace(' ', 'T'), window_ts)).fetchone()
print(f"'{order_ts.replace(' ', 'T')}' >= '{window_ts}': {result2[0]}")

# Test with date()
result3 = conn.execute("SELECT date(?) >= date(?)", (order_ts, window_ts)).fetchone()
print(f"date('{order_ts}') >= date('{window_ts}'): {result3[0]}")

# Test strftime
result4 = conn.execute("SELECT strftime('%s', ?) >= strftime('%s', ?)", (order_ts, window_ts)).fetchone()
print(f"strftime('%s', '{order_ts}') >= strftime('%s', '{window_ts}'): {result4[0]}")

# Check what the actual order timestamps look like
orders = conn.execute("SELECT created_at, typeof(created_at) FROM orders WHERE id LIKE 'dddddddd-%' LIMIT 3").fetchall()
print("\nOrder timestamps:")
for o in orders:
    print(f"  {o[0]} (type: {o[1]})")