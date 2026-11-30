import sqlite3
import os

# Check all possible database files
for root, dirs, files in os.walk('.'):
    for f in files:
        if f.endswith('.db'):
            path = os.path.join(root, f)
            try:
                conn = sqlite3.connect(path)
                tables = conn.execute('SELECT name FROM sqlite_master WHERE type="table"').fetchall()
                print(f"{path}: {[t[0] for t in tables]}")
                conn.close()
            except Exception as e:
                print(f"{path}: ERROR - {e}")

# Also check the connect function
from app.core.database import connect
with connect() as conn:
    tables = conn.execute('SELECT name FROM sqlite_master WHERE type="table"').fetchall()
    print(f"\nVia connect(): {[t[0] for t in tables]}")