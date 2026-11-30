from app.core.database import connect
from pathlib import Path

MIGRATIONS_DIR = Path(__file__).resolve().parent / "app" / "migrations"

with connect() as connection:
    connection.execute(
        """
        CREATE TABLE IF NOT EXISTS schema_migrations (
            version TEXT PRIMARY KEY,
            applied_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
        )
        """
    )
    applied = {
        row["version"]
        for row in connection.execute("SELECT version FROM schema_migrations").fetchall()
    }
    print(f"Already applied: {applied}")

    for migration_path in sorted(MIGRATIONS_DIR.glob("*.sql")):
        version = migration_path.stem
        print(f"Processing: {version}")
        if version in applied:
            print(f"  Skipping (already applied)")
            continue
        statements = migration_path.read_text(encoding="utf-8").split(";")
        with connection:
            for statement in statements:
                if statement.strip():
                    print(f"  Executing: {statement.strip()[:80]}...")
                    connection.execute(statement)
            connection.execute(
                "INSERT INTO schema_migrations (version) VALUES (?)", (version,)
            )
        print(f"Applied migration: {version}")

print("Done")