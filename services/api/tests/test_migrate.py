import sqlite3

import pytest

from app import migrate


def test_migrations_roll_back_schema_when_a_statement_fails(tmp_path, monkeypatch):
    db = tmp_path / "test.db"
    migrations = tmp_path / "migrations"
    migrations.mkdir()
    monkeypatch.setattr(migrate, "MIGRATIONS_DIR", migrations)
    from app.core.database import SQLiteConnection

    def connect_test():
        return sqlite3.connect(db, factory=SQLiteConnection)

    monkeypatch.setattr(migrate, "connect", connect_test)
    script = migrations / "001_test.sql"
    script.write_text("CREATE TABLE audit (message TEXT); INSERT INTO missing VALUES (1);")
    with pytest.raises(sqlite3.OperationalError):
        migrate.apply_migrations()
    with connect_test() as connection:
        assert connection.execute("SELECT name FROM sqlite_master WHERE name = 'audit'").fetchone() is None
        assert connection.execute("SELECT count(*) FROM schema_migrations").fetchone() == (0,)

    script.write_text("CREATE TABLE audit (message TEXT); INSERT INTO audit VALUES ('a;b');")
    (migrations / "seed_dev.sql").write_text("INSERT INTO audit VALUES ('should not run');")
    migrate.apply_migrations()
    migrate.apply_migrations()
    with connect_test() as connection:
        assert connection.execute("SELECT message FROM audit").fetchall() == [("a;b",)]
        assert connection.execute("SELECT count(*) FROM schema_migrations").fetchone() == (1,)
