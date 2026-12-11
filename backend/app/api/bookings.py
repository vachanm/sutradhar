from datetime import UTC, datetime
from typing import Any
from uuid import UUID

from fastapi import APIRouter
from pydantic import BaseModel, Field

from app.core.errors import AppError, not_found
from app.core.security import Conn, Profile
from app.services.booking import (
    HOLD_MINUTES,
    can_refund,
    check_bookable,
    check_seats,
    effective_price,
)

router = APIRouter(tags=["bookings"])

BOOKING_SELECT = """
select b.*, p.status as payment_status, p.test_mode, p.provider,
       t.id as ticket_id, t.serial_no, t.qr_token, t.admits, t.checked_in_at,
       s.title, s.starts_at, s.duration_min, s.art_form, s.media, s.status as show_status,
       a.troupe_name, v.name as venue_name, v.address as venue_address,
       extensions.st_y(v.location::extensions.geometry) as venue_lat,
       extensions.st_x(v.location::extensions.geometry) as venue_lng
from public.bookings b
join public.shows s on s.id = b.show_id
join public.artists a on a.id = s.artist_id
join public.venues v on v.id = s.venue_id
left join public.payments p on p.id = b.payment_id
left join public.tickets t on t.booking_id = b.id
"""


def shape_booking(r: dict[str, Any]) -> dict[str, Any]:
    return {
        "id": r["id"],
        "status": r["status"],
        "qty": r["qty"],
        "price_each": r["price_each"],
        "amount": r["amount"],
        "deal_applied": r["deal_applied"],
        "referral_code": r["referral_code"],
        "hold_expires_at": r["hold_expires_at"],
        "created_at": r["created_at"],
        "payment": {
            "id": r["payment_id"],
            "status": r["payment_status"],
            "provider": r["provider"],
            "test_mode": r["test_mode"],
        },
        "show": {
            "id": r["show_id"],
            "title": r["title"],
            "starts_at": r["starts_at"],
            "duration_min": r["duration_min"],
            "art_form": r["art_form"],
            "media": r["media"],
            "status": r["show_status"],
            "troupe_name": r["troupe_name"],
            "venue_name": r["venue_name"],
            "venue_address": r["venue_address"],
            "venue_lat": r["venue_lat"],
            "venue_lng": r["venue_lng"],
        },
        "ticket": (
            {
                "id": r["ticket_id"],
                "serial_no": r["serial_no"],
                "qr_token": r["qr_token"],
                "admits": r["admits"],
                "checked_in_at": r["checked_in_at"],
            }
            if r["ticket_id"]
            else None
        ),
    }


async def load_booking(conn: Conn, booking_id: UUID, customer_id: UUID) -> dict[str, Any]:
    cur = await conn.execute(
        f"{BOOKING_SELECT} where b.id = %s and b.customer_id = %s", (booking_id, customer_id)
    )
    row = await cur.fetchone()
    if not row:
        raise not_found("booking")
    return shape_booking(row)


class BookingIn(BaseModel):
    show_id: UUID
    qty: int = Field(ge=1, le=20)
    referral_code: str | None = Field(default=None, max_length=40)


async def _seats_taken(conn: Conn, show_id: UUID) -> int:
    cur = await conn.execute(
        "select seats_taken from public.show_stats where show_id = %s", (show_id,)
    )
    return (await cur.fetchone())["seats_taken"]


@router.post("/bookings", status_code=201)
async def create_booking(body: BookingIn, profile: Profile, conn: Conn) -> dict[str, Any]:
    """Hold seats for HOLD_MINUTES while the customer pays."""
    now = datetime.now(UTC)
    async with conn.transaction():
        cur = await conn.execute(
            "select * from public.shows where id = %s for update", (body.show_id,)
        )
        show = await cur.fetchone()
        if not show:
            raise not_found("show")
        check_bookable(show, now)
        check_seats(body.qty, show["seats_total"], await _seats_taken(conn, body.show_id))

        code = None
        if body.referral_code:
            cur = await conn.execute(
                "select code from public.referral_partners where upper(code) = upper(%s)",
                (body.referral_code.strip(),),
            )
            ref = await cur.fetchone()
            if not ref:
                raise AppError(400, "invalid_referral", "That referral code was not found.")
            code = ref["code"]

        price = effective_price(show)
        amount = price.each * body.qty
        cur = await conn.execute(
            """insert into public.payments (type, amount, status, provider, test_mode, payer_id,
                 payee_artist_id)
               values ('ticket', %s, 'created', 'mock', true, %s, %s) returning id""",
            (amount, profile["id"], show["artist_id"]),
        )
        payment_id = (await cur.fetchone())["id"]
        cur = await conn.execute(
            """insert into public.bookings (show_id, customer_id, qty, price_each, amount,
                 deal_applied, referral_code, status, hold_expires_at, payment_id)
               values (%s, %s, %s, %s, %s, %s, %s, 'pending',
                       now() + make_interval(mins => %s), %s)
               returning id""",
            (
                body.show_id,
                profile["id"],
                body.qty,
                price.each,
                amount,
                price.deal_applied,
                code,
                HOLD_MINUTES,
                payment_id,
            ),
        )
        booking_id = (await cur.fetchone())["id"]
        await conn.execute(
            "update public.payments set booking_id = %s where id = %s", (booking_id, payment_id)
        )
    return await load_booking(conn, booking_id, profile["id"])


@router.post("/bookings/{booking_id}/pay/mock")
async def pay_mock(booking_id: UUID, profile: Profile, conn: Conn) -> dict[str, Any]:
    """TEST MODE payment: marks the payment paid and issues the ticket.

    Phase 3 adds Razorpay test-mode checkout; this stays as the offline fallback.
    """
    now = datetime.now(UTC)
    async with conn.transaction():
        cur = await conn.execute(
            "select * from public.bookings where id = %s and customer_id = %s for update",
            (booking_id, profile["id"]),
        )
        b = await cur.fetchone()
        if not b:
            raise not_found("booking")
        if b["status"] == "confirmed":
            return await load_booking(conn, booking_id, profile["id"])
        if b["status"] != "pending":
            raise AppError(409, "booking_closed", "This booking can no longer be paid.")

        if b["hold_expires_at"] is None or b["hold_expires_at"] < now:
            # Hold ran out: confirm only if the seats are still free.
            cur = await conn.execute(
                "select * from public.shows where id = %s for update", (b["show_id"],)
            )
            show = await cur.fetchone()
            try:
                check_bookable(show, now)
                check_seats(b["qty"], show["seats_total"], await _seats_taken(conn, b["show_id"]))
            except AppError:
                await conn.execute(
                    "update public.bookings set status = 'expired' where id = %s", (booking_id,)
                )
                raise

        await conn.execute(
            """update public.payments set status = 'paid', paid_at = now(),
                 provider_ref = 'mock_' || substr(md5(random()::text), 1, 12)
               where id = %s""",
            (b["payment_id"],),
        )
        await conn.execute(
            """update public.bookings set status = 'confirmed', confirmed_at = now(),
                 hold_expires_at = null where id = %s""",
            (booking_id,),
        )
        await conn.execute(
            "insert into public.tickets (booking_id, admits) values (%s, %s)",
            (booking_id, b["qty"]),
        )
    return await load_booking(conn, booking_id, profile["id"])


@router.post("/bookings/{booking_id}/cancel")
async def cancel_booking(booking_id: UUID, profile: Profile, conn: Conn) -> dict[str, Any]:
    now = datetime.now(UTC)
    async with conn.transaction():
        cur = await conn.execute(
            """select b.*, s.starts_at from public.bookings b
               join public.shows s on s.id = b.show_id
               where b.id = %s and b.customer_id = %s for update of b""",
            (booking_id, profile["id"]),
        )
        b = await cur.fetchone()
        if not b:
            raise not_found("booking")
        if b["status"] == "pending":
            await conn.execute(
                "update public.bookings set status = 'cancelled', cancelled_at = now() "
                "where id = %s",
                (booking_id,),
            )
        elif b["status"] == "confirmed":
            if not can_refund(b["starts_at"], now):
                raise AppError(
                    409, "too_late_to_cancel", "Tickets can be cancelled up to 24 hours before."
                )
            await conn.execute(
                "update public.bookings set status = 'refunded', cancelled_at = now() "
                "where id = %s",
                (booking_id,),
            )
            await conn.execute(
                "update public.payments set status = 'refunded' where id = %s", (b["payment_id"],)
            )
        else:
            raise AppError(409, "booking_closed", "This booking is already closed.")
    return await load_booking(conn, booking_id, profile["id"])


@router.get("/bookings")
async def my_bookings(profile: Profile, conn: Conn) -> list[dict[str, Any]]:
    cur = await conn.execute(
        f"{BOOKING_SELECT} where b.customer_id = %s order by s.starts_at desc", (profile["id"],)
    )
    return [shape_booking(r) for r in await cur.fetchall()]


@router.get("/bookings/{booking_id}")
async def get_booking(booking_id: UUID, profile: Profile, conn: Conn) -> dict[str, Any]:
    return await load_booking(conn, booking_id, profile["id"])
