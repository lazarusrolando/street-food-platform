from pathlib import Path

from app.core.database import connect


def seed_development_data() -> None:
    seed_file = Path(__file__).resolve().parents[3] / "scripts" / "seed_dev.sql"
    with connect() as connection:
        connection.executescript(seed_file.read_text(encoding="utf-8-sig"))


if __name__ == "__main__":
    seed_development_data()
    print("Development seed data loaded")
