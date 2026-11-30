import sqlite3
conn = sqlite3.connect('C:/Users/lazar/street-food-platform/streetfood.db')
orders = conn.execute('SELECT id, vendor_id, status, created_at FROM orders').fetchall()
for o in orders:
    print(o)
conn.close()