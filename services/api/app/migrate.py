import sqlite3
from contextlib import closing
from pathlib import Path

from app.core.database import connect

MIGRATIONS_DIR = Path(__file__).resolve().parent / "migrations"


def _statements(script: str):
    start = 0
    for end, character in enumerate(script):
        if character == ";" and sqlite3.complete_statement(script[start : end + 1]):
            yield script[start : end + 1]
            start = end + 1
    if script[start:].strip():
        # Execute a final statement without a semicolon; a trailing comment is a no-op.
        yield script[start:]


def apply_migrations() -> None:
    with closing(connect()) as connection:
        connection.execute(
            """
            CREATE TABLE IF NOT EXISTS schema_migrations (
                version TEXT PRIMARY KEY,
                applied_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
            )
            """
        )
        for migration_path in sorted(MIGRATIONS_DIR.glob("[0-9][0-9][0-9]_*.sql")):
            version = migration_path.stem
            with connection:
                # Explicitly include DDL and the version marker in the same transaction.
                connection.execute("BEGIN IMMEDIATE")
                if connection.execute(
                    "SELECT 1 FROM schema_migrations WHERE version = %s", (version,)
                ).fetchone():
                    continue
                for statement in _statements(migration_path.read_text(encoding="utf-8-sig")):
                    connection.execute(statement)
                connection.execute(
                    "INSERT INTO schema_migrations (version) VALUES (%s)", (version,)
                )
            print(f"Applied migration: {version}")


if __name__ == "__main__":
    apply_migrations()
