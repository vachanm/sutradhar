"""CLI: `uv run python -m app.db seed` — restore the demo seed data."""

import sys

import psycopg

from app.core.config import get_settings


def main() -> None:
    cmd = sys.argv[1] if len(sys.argv) > 1 else ""
    s = get_settings()
    if cmd != "seed":
        print("usage: python -m app.db seed")
        raise SystemExit(2)
    sql = s.seed_path.read_text(encoding="utf-8")
    with psycopg.connect(s.database_url) as conn, conn.transaction():
        conn.execute(sql)
    print("✓ demo seed restored")


if __name__ == "__main__":
    main()
