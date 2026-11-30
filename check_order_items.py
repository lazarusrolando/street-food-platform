import sqlite3
conn = sqlite3.connect('C:/Users/lazar/street-food-platform/streetfood.db')
items = conn.execute('SELECT order_id, menu_item_id, item_name, quantity FROM order_items WHERE order_id LIKE "dddddddd-%"').fetchall()
for i in items:
    print(i)
conn.close()