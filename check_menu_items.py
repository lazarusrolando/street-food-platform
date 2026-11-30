import sqlite3
conn = sqlite3.connect('C:/Users/lazar/street-food-platform/streetfood.db')
tables = conn.execute('PRAGMA table_info(menu_items)').fetchall()
for t in tables:
    print(t)
conn.close()