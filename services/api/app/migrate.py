from pathlib import Path

from app.core.database import connect

MIGRATIONS_DIR = Path(__file__).resolve().parent / "migrations"


def apply_migrations() -> None:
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

        for migration_path in sorted(MIGRATIONS_DIR.glob("*.sql")):
            version = migration_path.stem
            if version in applied:
                continue
            statements = migration_path.read_text(encoding="utf-8").split(";")
            with connection:
                for statement in statements:
                    if statement.strip():
                        connection.execute(statement)
                connection.execute(
                    "INSERT INTO schema_migrations (version) VALUES (%s)", (version,)
                )
            print(f"Applied migration: {version}")


if __name__ == "__main__":
    apply_migrations()

