"""Notifications inbox + device registration (push token, last browsing place)."""

import json
from typing import Any
from uuid import UUID

from fastapi import APIRouter
from pydantic import BaseModel, Field

from app.core.security import Conn, Profile

router = APIRouter(tags=["notifications"])


class DeviceIn(BaseModel):
    install_id: str = Field(min_length=8, max_length=64)
    expo_token: str | None = Field(default=None, max_length=200)
    platform: str | None = Field(default=None, max_length=20)
    language: str | None = Field(default=None, max_length=5)
    lat: float | None = Field(default=None, ge=-90, le=90)
    lng: float | None = Field(default=None, ge=-180, le=180)


@router.post("/me/devices")
async def register_device(body: DeviceIn, profile: Profile, conn: Conn) -> dict[str, Any]:
    """Called on app start and when the browsing place changes."""
    has_loc = body.lat is not None and body.lng is not None
    await conn.execute(
        """insert into public.devices (install_id, profile_id, expo_token, platform, language,
                                       location)
           values (%(i)s, %(p)s, %(t)s, %(pl)s, %(l)s,
                   case when %(has)s then public.geo_point(%(lat)s, %(lng)s) end)
           on conflict (install_id) do update set
             profile_id = excluded.profile_id,
             expo_token = coalesce(excluded.expo_token, public.devices.expo_token),
             platform = excluded.platform, language = excluded.language,
             location = coalesce(excluded.location, public.devices.location),
             updated_at = now()""",
        {
            "i": body.install_id,
            "p": profile["id"],
            "t": body.expo_token,
            "pl": body.platform,
            "l": body.language,
            "has": has_loc,
            "lat": body.lat,
            "lng": body.lng,
        },
    )
    if body.expo_token:  # one phone, one owner
        await conn.execute(
            "update public.devices set expo_token = null where expo_token = %s and install_id <> %s",
            (body.expo_token, body.install_id),
        )
    return {"ok": True, "push": bool(body.expo_token)}


@router.get("/notifications")
async def list_notifications(profile: Profile, conn: Conn, limit: int = 50) -> dict[str, Any]:
    cur = await conn.execute(
        """select id, kind, title, body, data, language, read_at, created_at
           from public.notifications where profile_id = %s
           order by created_at desc limit %s""",
        (profile["id"], min(max(limit, 1), 100)),
    )
    items = await cur.fetchall()
    cur = await conn.execute(
        "select count(*)::int as n from public.notifications where profile_id = %s and read_at is null",
        (profile["id"],),
    )
    unread = (await cur.fetchone())["n"]
    return json.loads(json.dumps({"unread": unread, "items": items}, default=str))


class ReadIn(BaseModel):
    ids: list[UUID] | None = None  # omit = mark all read


@router.post("/notifications/read")
async def mark_read(body: ReadIn, profile: Profile, conn: Conn) -> dict[str, Any]:
    if body.ids:
        await conn.execute(
            """update public.notifications set read_at = now()
               where profile_id = %s and id = any(%s) and read_at is null""",
            (profile["id"], body.ids),
        )
    else:
        await conn.execute(
            "update public.notifications set read_at = now() where profile_id = %s and read_at is null",
            (profile["id"],),
        )
    return {"ok": True}
