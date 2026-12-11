from typing import Any
from uuid import UUID

from fastapi import APIRouter

from app.api.shows_sql import shape_show, show_select
from app.core.security import Conn, Profile

router = APIRouter(tags=["saved"])


@router.get("/me/saved")
async def saved_shows(profile: Profile, conn: Conn, lang: str = "en") -> list[dict[str, Any]]:
    cur = await conn.execute(
        f"""{show_select(False)}
            join public.saved_shows ss on ss.show_id = s.id and ss.customer_id = %(pid)s
            where s.status = 'published' and s.starts_at > now()
            order by s.starts_at""",
        {"pid": profile["id"]},
    )
    return [shape_show(r, lang) for r in await cur.fetchall()]


@router.get("/me/saved/ids")
async def saved_ids(profile: Profile, conn: Conn) -> list[UUID]:
    cur = await conn.execute(
        "select show_id from public.saved_shows where customer_id = %s", (profile["id"],)
    )
    return [r["show_id"] for r in await cur.fetchall()]


@router.put("/me/saved/{show_id}", status_code=204)
async def save_show(show_id: UUID, profile: Profile, conn: Conn) -> None:
    await conn.execute(
        "insert into public.saved_shows (customer_id, show_id) values (%s, %s) "
        "on conflict do nothing",
        (profile["id"], show_id),
    )


@router.delete("/me/saved/{show_id}", status_code=204)
async def unsave_show(show_id: UUID, profile: Profile, conn: Conn) -> None:
    await conn.execute(
        "delete from public.saved_shows where customer_id = %s and show_id = %s",
        (profile["id"], show_id),
    )
