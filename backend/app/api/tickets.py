from datetime import UTC, datetime
from typing import Any
from uuid import UUID

from fastapi import APIRouter
from pydantic import BaseModel, Field

from app.api.bookings import BOOKING_SELECT, shape_booking
from app.core.errors import not_found
from app.core.security import Artist, Conn, Profile
from app.services.booking import decide_check_in

router = APIRouter(tags=["tickets"])

MESSAGES = {
    "valid": "Checked in.",
    "used": "Already checked in.",
    "invalid": "Not a valid ticket.",
    "wrong_show": "This ticket is for a different show.",
}


@router.get("/tickets")
async def my_tickets(profile: Profile, conn: Conn) -> list[dict[str, Any]]:
    """The wallet: confirmed bookings with their ticket, soonest first."""
    cur = await conn.execute(
        f"""{BOOKING_SELECT} where b.customer_id = %s and b.status = 'confirmed'
            and t.id is not null
            order by (s.starts_at + make_interval(mins => s.duration_min) < now()), s.starts_at""",
        (profile["id"],),
    )
    return [shape_booking(r) for r in await cur.fetchall()]


class CheckIn(BaseModel):
    qr_token: str = Field(min_length=6, max_length=200)
    show_id: UUID | None = None


@router.post("/tickets/check-in")
async def check_in(body: CheckIn, artist: Artist, conn: Conn) -> dict[str, Any]:
    token = body.qr_token.strip()
    async with conn.transaction():
        cur = await conn.execute(
            """select t.*, b.status as booking_status, b.show_id, s.artist_id, s.title,
                      p.name as customer_name
               from public.tickets t
               join public.bookings b on b.id = t.booking_id
               join public.shows s on s.id = b.show_id
               join public.profiles p on p.id = b.customer_id
               where t.qr_token = %s for update of t""",
            (token,),
        )
        ticket = await cur.fetchone()
        result = decide_check_in(ticket, artist["artist_id"], body.show_id)
        if result == "valid":
            await conn.execute(
                "update public.tickets set checked_in_at = now(), checked_in_by = %s where id = %s",
                (artist["id"], ticket["id"]),
            )
    out: dict[str, Any] = {"result": result, "message": MESSAGES[result]}
    if ticket and result in ("valid", "used"):
        out["ticket"] = {
            "serial_no": ticket["serial_no"],
            "admits": ticket["admits"],
            "customer_name": ticket["customer_name"],
            "show_title": ticket["title"],
            "checked_in_at": ticket["checked_in_at"],
        }
    return out


class BatchItem(BaseModel):
    qr_token: str = Field(min_length=6, max_length=200)
    show_id: UUID | None = None
    scanned_at: datetime | None = None


class Batch(BaseModel):
    items: list[BatchItem] = Field(min_length=1, max_length=500)


@router.post("/tickets/check-in/batch")
async def check_in_batch(body: Batch, artist: Artist, conn: Conn) -> dict[str, Any]:
    """Sync door scans made offline. Earliest scan wins; repeats come back as 'used'."""
    now = datetime.now(UTC)
    results = []
    async with conn.transaction():
        for item in sorted(body.items, key=lambda i: i.scanned_at or now):
            cur = await conn.execute(
                """select t.*, b.status as booking_status, b.show_id, s.artist_id
                   from public.tickets t
                   join public.bookings b on b.id = t.booking_id
                   join public.shows s on s.id = b.show_id
                   where t.qr_token = %s for update of t""",
                (item.qr_token.strip(),),
            )
            ticket = await cur.fetchone()
            result = decide_check_in(ticket, artist["artist_id"], item.show_id)
            if result == "valid":
                at = min(item.scanned_at or now, now)
                await conn.execute(
                    "update public.tickets set checked_in_at = %s, checked_in_by = %s "
                    "where id = %s",
                    (at, artist["id"], ticket["id"]),
                )
            results.append({"qr_token": item.qr_token, "result": result})
    return {"results": results}


@router.get("/shows/{show_id}/tickets")
async def show_tickets(show_id: UUID, artist: Artist, conn: Conn) -> dict[str, Any]:
    """Every valid ticket for a show — downloaded for offline door scanning."""
    cur = await conn.execute(
        "select id from public.shows where id = %s and artist_id = %s",
        (show_id, artist["artist_id"]),
    )
    if not await cur.fetchone():
        raise not_found("show")
    cur = await conn.execute(
        """select t.qr_token, t.serial_no, t.admits, t.checked_in_at, p.name as customer_name
           from public.tickets t
           join public.bookings b on b.id = t.booking_id
           join public.profiles p on p.id = b.customer_id
           where b.show_id = %s and b.status = 'confirmed'
           order by t.serial_no""",
        (show_id,),
    )
    rows = await cur.fetchall()
    return {"show_id": show_id, "count": len(rows), "tickets": rows}
