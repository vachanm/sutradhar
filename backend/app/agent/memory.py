"""Long-term memory per artist (preferences, usual venue/price, past decisions)."""

from typing import Any
from uuid import UUID

from psycopg.types.json import Jsonb

from app.core.security import Conn


async def get_memory(conn: Conn, artist_id: UUID) -> dict[str, Any]:
    cur = await conn.execute(
        "select key, value from public.agent_memory where artist_id = %s order by key", (artist_id,)
    )
    return {r["key"]: r["value"] for r in await cur.fetchall()}


async def set_memory(conn: Conn, artist_id: UUID, key: str, value: Any) -> None:
    await conn.execute(
        """insert into public.agent_memory (artist_id, key, value) values (%s, %s, %s)
           on conflict (artist_id, key) do update set value = excluded.value, updated_at = now()""",
        (artist_id, key[:60], Jsonb(value)),
    )
