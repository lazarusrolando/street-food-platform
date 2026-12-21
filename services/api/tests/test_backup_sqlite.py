import sqlite3
from contextlib import closing

import pytest

from app.backup_sqlite import snapshot


def test_snapshot_copies_committed_wal_without_overwriting(tmp_path):
    source = tmp_path / "original.db"
    destination = tmp_path / "backup.db"
    with closing(sqlite3.connect(source)) as connection:
        connection.execute("PRAGMA journal_mode=WAL")
        connection.execute("CREATE TABLE example (value INTEGER)")
        connection.execute("INSERT INTO example VALUES (42)")
        connection.commit()
        assert source.with_suffix(".db-wal").stat().st_size > 0
        snapshot(source, destination)
        with pytest.raises(FileExistsError):
            snapshot(source, destination)
    with closing(sqlite3.connect(destination)) as backup:
        assert backup.execute("SELECT value FROM example").fetchall() == [(42,)]
        assert backup.execute("PRAGMA journal_mode").fetchone() == ("delete",)
