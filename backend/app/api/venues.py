from typing import Any, Literal

from fastapi import APIRouter, Query
from pydantic import BaseModel, Field

from app.core.security import Conn, Profile

router = APIRouter(tags=["venues"])

VenueType = Literal[
    "theatre", "hall", "homestay", "temple_ground", "school", "outdoor", "workshop", "other"
]

SELECT = """select v.id, v.name, v.address, v.area, v.capacity, v.type,
  extensions.st_y(v.location::extensions.geometry) as lat,
  extensions.st_x(v.location::extensions.geometry) as lng,
  {distance} as distance_km
from public.venues v"""


class VenueIn(BaseModel):
    name: str = Field(min_length=2, max_length=120)
    address: str | None = Field(default=None, max_length=300)
    area: str | None = Field(default=None, max_length=80)
    lat: float = Field(ge=-90, le=90)
    lng: float = Field(ge=-180, le=180)
    capacity: int | None = Field(default=None, gt=0, le=100_000)
    type: VenueType = "hall"


@router.get("/venues")
async def list_venues(
    conn: Conn,
    lat: float | None = Query(default=None, ge=-90, le=90),
    lng: float | None = Query(default=None, ge=-180, le=180),
    q: str | None = Query(default=None, max_length=80),
    limit: int = Query(default=50, ge=1, le=100),
) -> list[dict[str, Any]]:
    has_loc = lat is not None and lng is not None
    dist = (
        "extensions.st_distance(v.location, public.geo_point(%(lat)s, %(lng)s)) / 1000.0"
        if has_loc
        else "null::float"
    )
    where = "where v.name ilike %(q)s or v.area ilike %(q)s" if q else ""
    order = "distance_km" if has_loc else "v.name"
    cur = await conn.execute(
        f"{SELECT.format(distance=dist)} {where} order by {order} limit %(limit)s",
        {"lat": lat, "lng": lng, "q": f"%{q}%" if q else None, "limit": limit},
    )
    rows = await cur.fetchall()
    for r in rows:
        if r["distance_km"] is not None:
            r["distance_km"] = round(r["distance_km"], 1)
    return rows


@router.post("/venues", status_code=201)
async def create_venue(body: VenueIn, profile: Profile, conn: Conn) -> dict[str, Any]:
    cur = await conn.execute(
        """insert into public.venues (name, address, area, location, capacity, type, added_by)
           values (%(name)s, %(address)s, %(area)s, public.geo_point(%(lat)s, %(lng)s),
                   %(capacity)s, %(type)s, %(by)s)
           returning id""",
        {**body.model_dump(), "by": profile["id"]},
    )
    vid = (await cur.fetchone())["id"]
    cur = await conn.execute(f"{SELECT.format(distance='null::float')} where v.id = %s", (vid,))
    return await cur.fetchone()
