from typing import Any
from uuid import UUID

from fastapi import APIRouter, Query

from app.core.errors import not_found
from app.core.security import Conn

router = APIRouter(tags=["guides"])

SELECT = """select g.id, p.name, g.languages, g.areas, g.bio, g.rate_hour, g.rate_day,
  g.meeting_points, g.verified, p.avatar_url,
  extensions.st_y(g.home_location::extensions.geometry) as lat,
  extensions.st_x(g.home_location::extensions.geometry) as lng,
  {distance} as distance_km
from public.guides g join public.profiles p on p.id = g.profile_id"""


def _dist(has_loc: bool) -> str:
    return (
        "extensions.st_distance(g.home_location, public.geo_point(%(lat)s, %(lng)s)) / 1000.0"
        if has_loc
        else "null::float"
    )


def _round(rows: list[dict[str, Any]]) -> list[dict[str, Any]]:
    for r in rows:
        if r["distance_km"] is not None:
            r["distance_km"] = round(r["distance_km"], 1)
    return rows


@router.get("/guides")
async def list_guides(
    conn: Conn,
    lat: float | None = Query(default=None, ge=-90, le=90),
    lng: float | None = Query(default=None, ge=-180, le=180),
    radius_km: float | None = Query(default=None, gt=0, le=2000),
    language: str | None = None,
    area: str | None = Query(default=None, max_length=80),
    limit: int = Query(default=30, ge=1, le=100),
) -> list[dict[str, Any]]:
    has_loc = lat is not None and lng is not None
    where, p = [], {"lat": lat, "lng": lng, "limit": limit}
    if language:
        where.append("%(language)s = any(g.languages)")
        p["language"] = language
    if area:
        where.append("exists (select 1 from unnest(g.areas) a where a ilike %(area)s)")
        p["area"] = f"%{area}%"
    if has_loc and radius_km:
        where.append(
            "extensions.st_dwithin(g.home_location, public.geo_point(%(lat)s, %(lng)s), %(r)s)"
        )
        p["r"] = radius_km * 1000
    clause = f"where {' and '.join(where)}" if where else ""
    order = "distance_km" if has_loc else "p.name"
    cur = await conn.execute(
        f"{SELECT.format(distance=_dist(has_loc))} {clause} order by {order} limit %(limit)s", p
    )
    return _round(await cur.fetchall())


@router.get("/guides/{guide_id}")
async def get_guide(guide_id: UUID, conn: Conn) -> dict[str, Any]:
    cur = await conn.execute(
        f"{SELECT.format(distance='null::float')} where g.id = %(id)s", {"id": guide_id}
    )
    guide = await cur.fetchone()
    if not guide:
        raise not_found("guide")
    cur = await conn.execute(
        """select id, starts_at, ends_at, status from public.guide_slots
           where guide_id = %s and status = 'open' and starts_at > now()
           order by starts_at limit 30""",
        (guide_id,),
    )
    return {**guide, "slots": await cur.fetchall()}
