import hashlib
import re
from typing import Any, Literal

from fastapi import APIRouter
from psycopg.types.json import Jsonb
from pydantic import BaseModel, Field

from app.api.shows_sql import localise
from app.core.errors import not_found
from app.core.security import Conn, Profile

router = APIRouter(tags=["art forms"])


CATEGORY_ICON = {
    "dance": "mohiniyattam",
    "theatre": "yakshagana",
    "ritual": "kathakali",
    "martial": "kalaripayattu",
    "drums": "dollu-kunitha",
    "music": "music",
    "puppetry": "puppet",
    "story": "theatre",
    "painting": "brush",
    "craft": "craft",
    "walk": "walk",
}
Category = Literal[
    "dance", "theatre", "ritual", "martial", "drums", "music",
    "puppetry", "story", "painting", "craft", "walk",
]  # fmt: skip

SELECT = """select f.slug, f.name, f.icon, f.region, f.description, f.category, f.is_custom,
                  (f.story_sections ? 'en') as has_story,
                  (select count(*) from public.shows s
                    where s.art_form = f.slug and s.status = 'published'
                      and s.starts_at > now())::int as upcoming_shows
             from public.art_forms f"""


def _out(r: dict[str, Any], lang: str) -> dict[str, Any]:
    return {
        "slug": r["slug"],
        "name": localise(r["name"], lang),
        "icon": r["icon"],
        "region": r["region"],
        "category": r["category"],
        "is_custom": r["is_custom"],
        "description": localise(r["description"], lang),
        "has_story": r["has_story"],
        "upcoming_shows": r["upcoming_shows"],
    }


@router.get("/art-forms")
async def list_art_forms(conn: Conn, lang: str = "en") -> list[dict[str, Any]]:
    """The whole catalogue (≈140 forms + ones artists added), A–Z."""
    cur = await conn.execute(SELECT + " order by lower(f.name->>'en')")
    return [_out(r, lang) for r in await cur.fetchall()]


class ArtFormIn(BaseModel):
    name: str = Field(min_length=2, max_length=60)
    category: Category | None = None
    region: str | None = Field(default=None, max_length=80)
    language: str | None = None


def _slug(name: str) -> str:
    base = re.sub(r"[^a-z0-9]+", "-", name.lower()).strip("-")
    if len(base) >= 3:
        return f"custom-{base[:40]}"
    # Non-Latin name: stable short hash so the same name maps to the same slug.
    return "custom-" + hashlib.sha1(name.strip().lower().encode()).hexdigest()[:10]


@router.post("/art-forms", status_code=201)
async def add_art_form(body: ArtFormIn, profile: Profile, conn: Conn) -> dict[str, Any]:
    """An artist's form isn't in the catalogue: add it (or return the matching one)."""
    name = " ".join(body.name.split())
    cur = await conn.execute(
        SELECT + " where lower(f.name->>'en') = lower(%(n)s) or exists ("
        "select 1 from jsonb_each_text(f.name) j where lower(j.value) = lower(%(n)s)) limit 1",
        {"n": name},
    )
    found = await cur.fetchone()
    if found:
        return _out(found, body.language or "en")
    slug = _slug(name)
    names = {"en": name}
    if body.language and body.language != "en":
        names[body.language] = name
    cat = body.category or "dance"
    await conn.execute(
        """insert into public.art_forms (slug, name, icon, region, category, is_custom, added_by)
           values (%s, %s, %s, %s, %s, true, %s) on conflict (slug) do nothing""",
        (slug, Jsonb(names), CATEGORY_ICON[cat], body.region, cat, profile["id"]),
    )
    await conn.execute(
        "insert into public.audit_log (actor_id, action, data) values (%s, 'art_form.add', %s)",
        (profile["id"], Jsonb({"slug": slug, "name": name})),
    )
    cur = await conn.execute(SELECT + " where f.slug = %s", (slug,))
    return _out(await cur.fetchone(), body.language or "en")


@router.get("/art-forms/{slug}/story")
async def art_form_story(slug: str, conn: Conn, lang: str = "en") -> dict[str, Any]:
    """Stored story in that language, or a Sarvam translation of the English (kept)."""
    from app.api.extras import STORY_LANGS, story_sections

    cur = await conn.execute("select name from public.art_forms where slug = %s", (slug,))
    r = await cur.fetchone()
    if not r:
        raise not_found("art form")
    sections, used, auto = await story_sections(conn, slug, lang)
    return {
        "slug": slug,
        "name": localise(r["name"], used),
        "language": used,
        "auto_translated": auto,
        "available_languages": STORY_LANGS if sections else [],
        "sections": sections,
    }
