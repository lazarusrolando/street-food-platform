import sqlite3
conn = sqlite3.connect('C:/Users/lazar/street-food-platform/streetfood.db')
locs = conn.execute('SELECT vendor_id, latitude, longitude, location_type, is_active, expires_at FROM vendor_locations WHERE vendor_id LIKE "aaaaaaaa-%"').fetchall()
for l in locs:
    print(l)
conn.close()