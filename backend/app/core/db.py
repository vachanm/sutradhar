"""Postgres access (psycopg 3, async pool). Rows come back as dicts."""

from collections.abc import AsyncIterator
from contextlib import asynccontextmanager
from pathlib import Path

from psycopg import AsyncConnection
from psycopg.rows import dict_row
from psycopg_pool import AsyncConnectionPool

from app.core.config import get_settings

_pool: AsyncConnectionPool | None = None


async def open_pool() -> None:
    global _pool
    url = get_settings().database_url
    if not url or _pool is not None:
        return
    _pool = AsyncConnectionPool(
        url,
        min_size=1,
        max_size=6,
        kwargs={"row_factory": dict_row, "autocommit": True},
        open=False,
    )
    await _pool.open(wait=False)


async def close_pool() -> None:
    global _pool
    if _pool is not None:
        await _pool.close()
        _pool = None


@asynccontextmanager
async def connection() -> AsyncIterator[AsyncConnection]:
    if _pool is None:
        raise RuntimeError("Database is not configured: set DATABASE_URL in backend/.env")
    async with _pool.connection() as conn:
        yield conn


async def get_conn() -> AsyncIterator[AsyncConnection]:
    """FastAPI dependency."""
    async with connection() as conn:
        yield conn


async def run_sql_file(path: str) -> None:
    """Run a multi-statement SQL file in one transaction (used by demo reset)."""
    sql = Path(path).read_text(encoding="utf-8")
    async with connection() as conn, conn.transaction():
        await conn.execute(sql)  # no params → simple protocol, multiple statements OK
