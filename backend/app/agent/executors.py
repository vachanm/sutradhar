"""What actually runs after the artist says yes. Reuses the API's own functions."""

from typing import Any
from uuid import UUID

from app.api import artist as artist_api
from app.api import shows as shows_api
from app.core.errors import AppError, not_found
from app.core.security import Conn


async def publish_show(conn: Conn, artist: dict[str, Any], a: dict[str, Any]) -> dict[str, Any]:
    from app.agent.fmt import IST
    from app.agent.memory import set_memory

    s = await shows_api.publish_show(UUID(a["show_id"]), artist, conn)
    # Learn the artist's habits for next time ("same as usual").
    start = s["starts_at"].astimezone(IST)
    await set_memory(
        conn,
        artist["artist_id"],
        "usual_show",
        {
            "start": f"{start:%H:%M}",
            "duration_min": s["duration_min"],
            "seats": s["seats_total"],
            "price": s["price"],
        },
    )
    await set_memory(
        conn,
        artist["artist_id"],
        "usual_venue",
        {"venue_id": str(s["venue"]["id"]), "name": s["venue"]["name"]},
    )
    return {"published": True, "show_id": s["id"], "title": s["title"]}


async def update_show(conn: Conn, artist: dict[str, Any], a: dict[str, Any]) -> dict[str, Any]:
    patch = shows_api.ShowPatch(**a["changes"])
    s = await shows_api.update_show(UUID(a["show_id"]), patch, artist, conn)
    return {"updated": True, "show_id": s["id"]}


async def cancel_show(conn: Conn, artist: dict[str, Any], a: dict[str, Any]) -> dict[str, Any]:
    s = await shows_api.cancel_show(UUID(a["show_id"]), artist, conn)
    return {"cancelled": True, "show_id": s["id"]}


async def offer_discount(conn: Conn, artist: dict[str, Any], a: dict[str, Any]) -> dict[str, Any]:
    cur = await conn.execute(
        """update public.shows set deal_price = %s, deal_active = true
           where id = %s and artist_id = %s and status = 'published' and price > %s
           returning id, title, price, deal_price""",
        (a["deal_price"], a["show_id"], artist["artist_id"], a["deal_price"]),
    )
    row = await cur.fetchone()
    if not row:
        raise AppError(409, "deal_not_possible", "That discount can't be applied to this show.")
    from app.jobs.proactive import announce_deal

    told = await announce_deal(conn, row["id"])
    return {"deal_active": True, **row, "customers_told": told}


async def request_payout(conn: Conn, artist: dict[str, Any], a: dict[str, Any]) -> dict[str, Any]:
    p = await artist_api.request_payout(artist, conn)
    return {"paid_out": p["amount"], "split": p["split"], "test_mode": True}


async def set_troupe_split(conn: Conn, artist: dict[str, Any], a: dict[str, Any]) -> dict[str, Any]:
    body = artist_api.TroupeIn(members=[artist_api.MemberIn(**m) for m in a["members"]])
    members = await artist_api.set_troupe(body, artist, conn)
    return {"members": [{"name": m["name"], "share_percent": m["share_percent"]} for m in members]}


async def update_profile(conn: Conn, artist: dict[str, Any], a: dict[str, Any]) -> dict[str, Any]:
    out = await artist_api.update_artist(artist_api.ArtistPatch(**a["changes"]), artist, conn)
    return {"updated": True, "troupe_name": out["troupe_name"]}


async def accept_request(conn: Conn, artist: dict[str, Any], a: dict[str, Any]) -> dict[str, Any]:
    from app.api.private import artist_quote

    return await artist_quote(
        conn,
        artist,
        a["request_id"],
        advance_percent=int(a.get("advance_percent") or 30),
        via="voice",
    )


async def send_counter_offer(
    conn: Conn, artist: dict[str, Any], a: dict[str, Any]
) -> dict[str, Any]:
    from app.api.private import artist_quote

    return await artist_quote(
        conn,
        artist,
        a["request_id"],
        amount=int(a["amount"]),
        advance_percent=int(a.get("advance_percent") or 30),
        message=a.get("message"),
        via="voice",
    )


async def decline_request(conn: Conn, artist: dict[str, Any], a: dict[str, Any]) -> dict[str, Any]:
    from app.api.private import artist_decline

    return await artist_decline(conn, artist, a["request_id"], via="voice")


async def create_contract(conn: Conn, artist: dict[str, Any], a: dict[str, Any]) -> dict[str, Any]:
    from app.api.private import start_contract

    cur = await conn.execute(
        "select * from public.quotes where request_id = %s and artist_id = %s and status = 'accepted' "
        "order by created_at desc limit 1",
        (a["request_id"], artist["artist_id"]),
    )
    q = await cur.fetchone()
    if not q:
        raise AppError(409, "no_accepted_quote", "The organiser has not accepted a quote yet.")
    c = await start_contract(conn, q)
    return {"contract_id": str(c["id"]), "status": c["status"]}


async def confirm_contract(conn: Conn, artist: dict[str, Any], a: dict[str, Any]) -> dict[str, Any]:
    from app.api.private import artist_sign

    return await artist_sign(conn, artist, a["contract_id"], via="voice")


async def cancel_contract(conn: Conn, artist: dict[str, Any], a: dict[str, Any]) -> dict[str, Any]:
    from app.api.private import artist_cancel_contract

    return await artist_cancel_contract(conn, artist, a["contract_id"], via="voice")


EXECUTORS = {
    "publish_show": publish_show,
    "update_show": update_show,
    "cancel_show": cancel_show,
    "offer_discount": offer_discount,
    "request_payout": request_payout,
    "set_troupe_split": set_troupe_split,
    "update_profile": update_profile,
    "accept_request": accept_request,
    "send_counter_offer": send_counter_offer,
    "decline_request": decline_request,
    "create_contract": create_contract,
    "confirm_contract": confirm_contract,
    "cancel_contract": cancel_contract,
}


async def own_show(conn: Conn, artist: dict[str, Any], show_id: str) -> dict[str, Any]:
    try:
        sid = UUID(str(show_id))
    except ValueError as e:
        raise not_found("show") from e
    cur = await conn.execute(
        """select s.*, st.seats_taken, st.seats_sold, st.revenue, v.name as venue_name
           from public.shows s join public.show_stats st on st.show_id = s.id
           join public.venues v on v.id = s.venue_id
           where s.id = %s and s.artist_id = %s""",
        (sid, artist["artist_id"]),
    )
    row = await cur.fetchone()
    if not row:
        raise not_found("show")
    return row
