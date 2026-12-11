from typing import Any

from fastapi import APIRouter

from app.api.shows_sql import localise
from app.core.errors import not_found
from app.core.security import Conn

router = APIRouter(tags=["art forms"])


@router.get("/art-forms")
async def list_art_forms(conn: Conn, lang: str = "en") -> list[dict[str, Any]]:
    cur = await conn.execute(
        "select slug, name, icon, region, description, "
        "(story_sections ? 'en') as has_story from public.art_forms order by slug"
    )
    return [
        {
            "slug": r["slug"],
            "name": localise(r["name"], lang),
            "icon": r["icon"],
            "region": r["region"],
            "description": localise(r["description"], lang),
            "has_story": r["has_story"],
        }
        for r in await cur.fetchall()
    ]


@router.get("/art-forms/{slug}/story")
async def art_form_story(slug: str, conn: Conn, lang: str = "en") -> dict[str, Any]:
    cur = await conn.execute(
        "select name, story_sections from public.art_forms where slug = %s", (slug,)
    )
    r = await cur.fetchone()
    if not r:
        raise not_found("art form")
    stories = r["story_sections"] or {}
    used = lang if lang in stories else "en"
    return {
        "slug": slug,
        "name": localise(r["name"], used),
        "language": used,
        "available_languages": sorted(stories.keys()),
        "sections": stories.get(used, []),
    }
