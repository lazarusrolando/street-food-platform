import contextlib
import re
import sqlite3
import uuid
from collections.abc import Generator, Sequence
from datetime import date, datetime, time
from decimal import Decimal
from pathlib import Path
from typing import Any

from app.core.config import settings


class SQLiteConnection(sqlite3.Connection):
    """SQLite connection with small compatibility helpers for parameterized app SQL."""

    def execute(self, sql: str, parameters: Sequence[Any] = (), /) -> sqlite3.Cursor:
        return super().execute(_sqlite_sql(sql), _sqlite_parameters(parameters))

    def executemany(self, sql: str, seq_of_parameters: Sequence[Sequence[Any]], /) -> sqlite3.Cursor:
        return super().executemany(
            _sqlite_sql(sql), (_sqlite_parameters(row) for row in seq_of_parameters)
        )

    @contextlib.contextmanager
    def transaction(self) -> Generator["SQLiteConnection", None, None]:
        """psycopg-style transaction block: commit on success, roll back on error.

        Nested blocks become SQLite savepoints so inner failures only undo
        the inner block's statements.
        """
        if self.in_transaction:
            savepoint = f"_sp_{uuid.uuid4().hex}"
            self.execute(f"SAVEPOINT {savepoint}")
            try:
                yield self
            except BaseException:
                self.execute(f"ROLLBACK TO {savepoint}")
                self.execute(f"RELEASE {savepoint}")
                raise
            else:
                self.execute(f"RELEASE {savepoint}")
        else:
            with self:
                yield self


def _sqlite_sql(sql: str) -> str:
    sql = sql.replace("%s", "?")
    sql = re.sub(r"::(?:text|uuid|numeric|float|double precision|integer)", "", sql, flags=re.I)
    sql = re.sub(r"\bnow\(\)", "CURRENT_TIMESTAMP", sql, flags=re.I)
    sql = re.sub(r"\s+FOR\s+(?:UPDATE|SHARE)\b", "", sql, flags=re.I)
    return re.sub(r"\bILIKE\b", "LIKE", sql, flags=re.I)


def _sqlite_parameters(parameters: Sequence[Any]) -> tuple[Any, ...]:
    def adapt(value: Any) -> Any:
        if isinstance(value, uuid.UUID):
            return str(value)
        if isinstance(value, datetime):
            return value.isoformat()
        if isinstance(value, (date, time)):
            return value.isoformat()
        if isinstance(value, Decimal):
            return float(value)
        return value

    return tuple(adapt(value) for value in parameters)


def connect() -> SQLiteConnection:
    raw_path = settings.database_url.removeprefix("sqlite:///")
    if raw_path == ":memory:":
        database_path = raw_path
    else:
        path = Path(raw_path)
        if not path.is_absolute():
            path = Path(__file__).resolve().parents[4] / path
        path.parent.mkdir(parents=True, exist_ok=True)
        database_path = str(path)
    connection = sqlite3.connect(
        database_path,
        timeout=30,
        check_same_thread=False,
        factory=SQLiteConnection,
    )
    connection.row_factory = lambda cursor, row: dict(
        zip((column[0] for column in cursor.description), row)
    )
    connection.execute("PRAGMA foreign_keys = ON")
    connection.execute("PRAGMA journal_mode = WAL")
    return connection


def get_db() -> Generator[SQLiteConnection, None, None]:
    connection = connect()
    try:
        yield connection
        connection.commit()
    except Exception:
        connection.rollback()
        raise
    finally:
        connection.close()

