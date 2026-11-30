import os
from pathlib import Path

# This mimics trending.py location
raw_path = os.getenv("DATABASE_URL", "sqlite:///streetfood.db").removeprefix("sqlite:///")
print(f"Raw path: {raw_path}")
path = Path(raw_path)
print(f"Path: {path}")
print(f"Is absolute: {path.is_absolute()}")
if not path.is_absolute():
    # From app/core/trending.py -> parents[4] = street-food-platform (repo root)
    resolved = Path(__file__).resolve().parents[4] / path
    print(f"Resolved: {resolved}")
    print(f"Exists: {resolved.is_file()}")