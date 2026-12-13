"""Notifications (CLAUDE.md §5.1, §5.2, §6.5): stored in-app in the reader's language and
pushed to their phones. Each alert can be played aloud in the app (Sarvam TTS)."""

import asyncio
import logging
from typing import Any
from uuid import UUID

from psycopg.types.json import Jsonb

from app.core.security import Conn
from app.services import push
from app.voice.translate import translate

log = logging.getLogger(__name__)

Kind = str  # agent | deal | booking | reminder | payment | summary | cancel | info


async def _localise(text: str, lang: str) -> str:
    if not text or lang == "en":
        return text
    try:
        return await translate(text, lang)
    except Exception:  # noqa: BLE001 - English is better than nothing
        log.warning("notification translate failed (%s)", lang, exc_info=True)
        return text


async def notify(
    conn: Conn,
    profile_id: UUID | str,
    *,
    kind: Kind,
    title: str,
    body: str,
    data: dict[str, Any] | None = None,
    dedupe_key: str | None = None,
) -> dict[str, Any] | None:
    """Store + push one notification. Returns None if this dedupe_key was already sent."""
    cur = await conn.execute(
        "select coalesce(language, 'en') as lang from public.profiles where id = %s",
        (profile_id,),
    )
    row = await cur.fetchone()
    if not row:
        return None
    lang = row["lang"]
    if dedupe_key:
        cur = await conn.execute(
            "select 1 from public.notifications where dedupe_key = %s", (dedupe_key,)
        )
        if await cur.fetchone():
            return None
    t, b = await asyncio.gather(_localise(title, lang), _localise(body, lang))
    cur = await conn.execute(
        """insert into public.notifications
             (profile_id, kind, title, body, data, language, dedupe_key)
           values (%s, %s, %s, %s, %s, %s, %s)
           on conflict (dedupe_key) where dedupe_key is not null do nothing
           returning *""",
        (profile_id, kind, t, b, Jsonb({**(data or {}), "kind": kind}), lang, dedupe_key),
    )
    n = await cur.fetchone()
    if not n:
        return None
    cur = await conn.execute(
        "select expo_token from public.devices where profile_id = %s and expo_token is not null",
        (profile_id,),
    )
    tokens = [r["expo_token"] for r in await cur.fetchall()]
    if tokens:
        payload = {**(data or {}), "kind": kind, "notification_id": str(n["id"])}
        tickets = await push.send([push.message(tk, t, b, payload) for tk in tokens])
        dead = [
            tk
            for tk, ticket in zip(tokens, tickets, strict=False)
            if (ticket.get("details") or {}).get("error") == "DeviceNotRegistered"
        ]
        if dead:
            await conn.execute(
                "update public.devices set expo_token = null where expo_token = any(%s)", (dead,)
            )
        if any(tk.get("status") == "ok" for tk in tickets):
            await conn.execute(
                "update public.notifications set pushed_at = now() where id = %s", (n["id"],)
            )
    return n


async def notify_nearby_customers(
    conn: Conn,
    *,
    lat: float,
    lng: float,
    radius_km: float,
    kind: Kind,
    title: str,
    body: str,
    data: dict[str, Any],
    dedupe_prefix: str,
    exclude: list[UUID | str] | None = None,
) -> int:
    """Customers whose phone was last browsing near (lat, lng). Returns how many were told."""
    cur = await conn.execute(
        """select distinct d.profile_id from public.devices d
             join public.profiles p on p.id = d.profile_id
           where d.location is not null
             and extensions.st_dwithin(d.location, public.geo_point(%s, %s), %s)
             and not (d.profile_id = any(%s))
             and not exists (select 1 from public.artists a where a.profile_id = d.profile_id)""",
        (lat, lng, radius_km * 1000, [str(x) for x in (exclude or [])]),
    )
    sent = 0
    for r in await cur.fetchall():
        if await notify(
            conn,
            r["profile_id"],
            kind=kind,
            title=title,
            body=body,
            data=data,
            dedupe_key=f"{dedupe_prefix}:{r['profile_id']}",
        ):
            sent += 1
    return sent
