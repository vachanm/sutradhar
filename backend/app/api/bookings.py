from datetime import UTC, datetime
from typing import Any
from urllib.parse import urlencode, urlparse
from uuid import UUID

from fastapi import APIRouter, Request
from fastapi.responses import RedirectResponse
from psycopg.types.json import Jsonb
from pydantic import BaseModel, Field

from app.core.errors import AppError, not_found
from app.core.security import Conn, Profile
from app.jobs.proactive import booking_confirmed
from app.services import payments_razorpay as rzp
from app.services.booking import (
    HOLD_MINUTES,
    can_refund,
    check_bookable,
    check_seats,
    effective_price,
    guide_amount,
    guide_hours,
)

router = APIRouter(tags=["bookings"])

BOOKING_SELECT = """
select b.*, p.status as payment_status, p.test_mode, p.provider, p.metadata as payment_meta,
       t.id as ticket_id, t.serial_no, t.qr_token, t.admits, t.checked_in_at,
       s.title, s.starts_at, s.duration_min, s.art_form, s.media, s.status as show_status,
       s.artist_share_percent, s.village_fund_percent,
       a.troupe_name, s.artist_id, v.name as venue_name, v.address as venue_address,
       extensions.st_y(v.location::extensions.geometry) as venue_lat,
       extensions.st_x(v.location::extensions.geometry) as venue_lng,
       gb.id as gb_id, gb.amount as gb_amount, gb.hours as gb_hours, gb.starts_at as gb_starts_at,
       gb.language as gb_language, gb.status as gb_status, gp.name as guide_name,
       gp.phone as guide_phone
from public.bookings b
join public.shows s on s.id = b.show_id
join public.artists a on a.id = s.artist_id
join public.venues v on v.id = s.venue_id
left join public.payments p on p.id = b.payment_id
left join public.tickets t on t.booking_id = b.id
left join public.guide_bookings gb on gb.id = b.guide_booking_id
left join public.guides g on g.id = gb.guide_id
left join public.profiles gp on gp.id = g.profile_id
"""


def shape_booking(r: dict[str, Any]) -> dict[str, Any]:
    tickets_amount = r["price_each"] * r["qty"]
    return {
        "id": r["id"],
        "status": r["status"],
        "qty": r["qty"],
        "price_each": r["price_each"],
        "tickets_amount": tickets_amount,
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
            "artist_id": r["artist_id"],
            "venue_name": r["venue_name"],
            "venue_address": r["venue_address"],
            "venue_lat": r["venue_lat"],
            "venue_lng": r["venue_lng"],
        },
        "guide": (
            {
                "id": r["gb_id"],
                "name": r["guide_name"],
                "phone": r["guide_phone"] if r["status"] == "confirmed" else None,
                "starts_at": r["gb_starts_at"],
                "hours": float(r["gb_hours"]),
                "language": r["gb_language"],
                "amount": r["gb_amount"],
                "status": r["gb_status"],
            }
            if r["gb_id"]
            else None
        ),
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


class GuideAddOn(BaseModel):
    guide_id: UUID
    slot_id: UUID
    language: str | None = Field(default=None, max_length=8)


class BookingIn(BaseModel):
    show_id: UUID
    qty: int = Field(ge=1, le=20)
    referral_code: str | None = Field(default=None, max_length=40)
    guide: GuideAddOn | None = None


async def _seats_taken(conn: Conn, show_id: UUID) -> int:
    cur = await conn.execute(
        "select seats_taken from public.show_stats where show_id = %s", (show_id,)
    )
    return (await cur.fetchone())["seats_taken"]


async def _reserve_guide(conn: Conn, add: GuideAddOn, customer_id: UUID, show_id: UUID):
    """Lock the slot and create a pending guide booking. Returns (id, amount)."""
    cur = await conn.execute(
        """select gs.*, g.rate_hour, g.languages from public.guide_slots gs
           join public.guides g on g.id = gs.guide_id
           where gs.id = %s and gs.guide_id = %s for update of gs""",
        (add.slot_id, add.guide_id),
    )
    slot = await cur.fetchone()
    if not slot or slot["status"] != "open" or slot["starts_at"] < datetime.now(UTC):
        raise AppError(409, "slot_taken", "That guide slot is no longer free.")
    cur = await conn.execute(
        """select 1 from public.guide_bookings gb
           join public.bookings b on b.guide_booking_id = gb.id
           where gb.slot_id = %s and (gb.status = 'confirmed'
             or (gb.status = 'pending' and b.status = 'pending' and b.hold_expires_at > now()))""",
        (add.slot_id,),
    )
    if await cur.fetchone():
        raise AppError(409, "slot_taken", "That guide slot is no longer free.")
    hours = guide_hours(slot["starts_at"], slot["ends_at"])
    amount = guide_amount(slot["rate_hour"], hours)
    language = add.language if add.language in slot["languages"] else slot["languages"][0]
    cur = await conn.execute(
        """insert into public.guide_bookings (guide_id, slot_id, customer_id, show_id, starts_at,
             hours, language, amount, status)
           values (%s, %s, %s, %s, %s, %s, %s, %s, 'pending') returning id""",
        (
            add.guide_id,
            add.slot_id,
            customer_id,
            show_id,
            slot["starts_at"],
            hours,
            language,
            amount,
        ),
    )
    return (await cur.fetchone())["id"], amount


@router.post("/bookings", status_code=201)
async def create_booking(body: BookingIn, profile: Profile, conn: Conn) -> dict[str, Any]:
    """Hold seats (and an optional guide slot) for HOLD_MINUTES while the customer pays."""
    now = datetime.now(UTC)
    async with conn.transaction():
        cur = await conn.execute(
            "select * from public.shows where id = %s for update", (body.show_id,)
        )
        show = await cur.fetchone()
        if not show:
            raise not_found("show")
        check_bookable(show, now)
        if show.get("hidden_for_review"):
            raise AppError(409, "under_review", "This show is being checked. Booking is paused.")
        check_seats(body.qty, show["seats_total"], await _seats_taken(conn, body.show_id))

        code = None
        if body.referral_code and body.referral_code.strip():
            cur = await conn.execute(
                "select code from public.referral_partners where upper(code) = upper(%s)",
                (body.referral_code.strip(),),
            )
            ref = await cur.fetchone()
            if not ref:
                raise AppError(400, "invalid_referral", "That referral code was not found.")
            code = ref["code"]

        guide_booking_id, guide_total = None, 0
        if body.guide:
            guide_booking_id, guide_total = await _reserve_guide(
                conn, body.guide, profile["id"], body.show_id
            )

        price = effective_price(show)
        amount = price.each * body.qty + guide_total
        cur = await conn.execute(
            """insert into public.payments (type, amount, status, provider, test_mode, payer_id,
                 payee_artist_id)
               values ('ticket', %s, 'created', 'mock', true, %s, %s) returning id""",
            (amount, profile["id"], show["artist_id"]),
        )
        payment_id = (await cur.fetchone())["id"]
        cur = await conn.execute(
            """insert into public.bookings (show_id, customer_id, qty, price_each, amount,
                 deal_applied, referral_code, guide_booking_id, status, hold_expires_at, payment_id)
               values (%s, %s, %s, %s, %s, %s, %s, %s, 'pending',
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
                guide_booking_id,
                HOLD_MINUTES,
                payment_id,
            ),
        )
        booking_id = (await cur.fetchone())["id"]
        await conn.execute(
            "update public.payments set booking_id = %s where id = %s", (booking_id, payment_id)
        )
        if guide_booking_id:
            await conn.execute(
                "update public.guide_bookings set payment_id = %s where id = %s",
                (payment_id, guide_booking_id),
            )
    return await load_booking(conn, booking_id, profile["id"])


async def _confirm(conn: Conn, booking_id: UUID, provider: str, provider_ref: str) -> None:
    """Mark paid → confirmed → ticket. Idempotent. Call inside a transaction."""
    now = datetime.now(UTC)
    cur = await conn.execute(
        "select * from public.bookings where id = %s for update", (booking_id,)
    )
    b = await cur.fetchone()
    if not b:
        raise not_found("booking")
    if b["status"] == "confirmed":
        return
    if b["status"] not in ("pending", "expired"):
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
        """update public.payments set status = 'paid', paid_at = now(), provider = %s,
             provider_ref = coalesce(%s, provider_ref) where id = %s""",
        (provider, provider_ref, b["payment_id"]),
    )
    await conn.execute(
        """update public.bookings set status = 'confirmed', confirmed_at = now(),
             hold_expires_at = null where id = %s""",
        (booking_id,),
    )
    await conn.execute(
        "insert into public.tickets (booking_id, admits) values (%s, %s) "
        "on conflict (booking_id) do nothing",
        (booking_id, b["qty"]),
    )
    if b["guide_booking_id"]:
        await conn.execute(
            "update public.guide_bookings set status = 'confirmed' where id = %s",
            (b["guide_booking_id"],),
        )
        await conn.execute(
            """update public.guide_slots set status = 'booked'
               where id = (select slot_id from public.guide_bookings where id = %s)""",
            (b["guide_booking_id"],),
        )


@router.post("/bookings/{booking_id}/pay/mock")
async def pay_mock(booking_id: UUID, profile: Profile, conn: Conn) -> dict[str, Any]:
    """TEST MODE in-app payment (fallback when Razorpay is unavailable)."""
    await load_booking(conn, booking_id, profile["id"])  # ownership check
    async with conn.transaction():
        await _confirm(conn, booking_id, "mock", f"mock_{booking_id.hex[:12]}")
    await booking_confirmed(conn, booking_id)
    return await load_booking(conn, booking_id, profile["id"])


# --- Razorpay (TEST MODE) -----------------------------------------------------


def _safe_return_url(url: str) -> str:
    scheme = urlparse(url).scheme
    if scheme not in ("exp", "exps", "sutradhar", "https", "http"):
        raise AppError(400, "invalid_return_url", "That return address is not allowed.")
    return url


class RazorpayStart(BaseModel):
    return_url: str = Field(min_length=5, max_length=500)


@router.post("/bookings/{booking_id}/pay/razorpay")
async def pay_razorpay(
    booking_id: UUID, body: RazorpayStart, request: Request, profile: Profile, conn: Conn
) -> dict[str, Any]:
    """Create a Razorpay TEST payment link; the app opens it in an in-app browser."""
    if not rzp.enabled():
        raise AppError(503, "payments_unavailable", "Online payment is not available right now.")
    booking = await load_booking(conn, booking_id, profile["id"])
    if booking["status"] == "confirmed":
        return {"already_paid": True, "booking": booking}
    if booking["status"] != "pending":
        raise AppError(409, "booking_closed", "This booking can no longer be paid.")
    return_url = _safe_return_url(body.return_url)
    callback = str(request.url_for("razorpay_callback"))
    link = await rzp.create_link(
        amount_rupees=booking["amount"],
        reference_id=f"bk_{booking_id.hex[:20]}_{int(datetime.now(UTC).timestamp())}",
        description=f"{booking['qty']} × {booking['show']['title']} (TEST MODE)",
        callback_url=callback,
        customer_name=profile.get("name"),
        customer_phone=profile.get("phone"),
    )
    async with conn.transaction():
        # Keep the seats while the customer is on the payment page.
        await conn.execute(
            "update public.bookings set hold_expires_at = greatest(hold_expires_at, "
            "now() + make_interval(mins => %s)) where id = %s",
            (rzp.LINK_MINUTES, booking_id),
        )
        await conn.execute(
            """update public.payments set provider = 'razorpay', status = 'pending',
                 provider_ref = %s, metadata = metadata || %s where id = %s""",
            (
                link["id"],
                Jsonb({"return_url": return_url, "short_url": link["short_url"]}),
                booking["payment"]["id"],
            ),
        )
    return {"url": link["short_url"], "payment_link_id": link["id"], "test_mode": True}


@router.get("/payments/razorpay/callback", name="razorpay_callback", include_in_schema=False)
async def razorpay_callback(
    conn: Conn,
    razorpay_payment_id: str = "",
    razorpay_payment_link_id: str = "",
    razorpay_payment_link_reference_id: str = "",
    razorpay_payment_link_status: str = "",
    razorpay_signature: str = "",
) -> RedirectResponse:
    """Razorpay redirects the in-app browser here; we verify and bounce back to the app."""
    cur = await conn.execute(
        "select id, type, booking_id, contract_id, metadata from public.payments where provider_ref = %s",
        (razorpay_payment_link_id,),
    )
    pay = await cur.fetchone()
    return_url = (pay or {}).get("metadata", {}).get("return_url") if pay else None
    status = "failed"
    signed = pay is not None and rzp.verify_link_signature(
        razorpay_payment_link_id,
        razorpay_payment_link_reference_id,
        razorpay_payment_link_status,
        razorpay_payment_id,
        razorpay_signature,
    )
    if signed and razorpay_payment_link_status == "paid":
        try:
            async with conn.transaction():
                await conn.execute(
                    "update public.payments set metadata = metadata || %s where id = %s",
                    (Jsonb({"razorpay_payment_id": razorpay_payment_id}), pay["id"]),
                )
                if pay["booking_id"]:
                    await _confirm(conn, pay["booking_id"], "razorpay", razorpay_payment_link_id)
                elif pay["contract_id"]:  # advance / balance of a private booking
                    from app.api.private import contract_payment_paid

                    await contract_payment_paid(
                        conn, pay["id"], "razorpay", razorpay_payment_link_id
                    )
                elif pay["type"] == "tip":
                    from app.api.extras import tip_paid

                    await tip_paid(conn, pay["id"], "razorpay", razorpay_payment_link_id)
                elif pay["type"] == "guide":
                    from app.api.extras import guide_booking_paid

                    await guide_booking_paid(conn, pay["id"], "razorpay", razorpay_payment_link_id)
            if pay["booking_id"]:
                await booking_confirmed(conn, pay["booking_id"])
            status = "paid"
        except AppError as e:
            status = e.code
    if not return_url:
        return RedirectResponse("/", status_code=302)
    sep = "&" if "?" in return_url else "?"
    qs = urlencode(
        {
            "status": status,
            "booking_id": str(pay["booking_id"] or "") if pay else "",
            "contract_id": str(pay["contract_id"] or "") if pay else "",
        }
    )
    return RedirectResponse(f"{return_url}{sep}{qs}", status_code=302)


@router.post("/bookings/{booking_id}/pay/razorpay/check")
async def check_razorpay(booking_id: UUID, profile: Profile, conn: Conn) -> dict[str, Any]:
    """Ask Razorpay directly (used if the redirect back to the app was missed)."""
    booking = await load_booking(conn, booking_id, profile["id"])
    if booking["status"] == "confirmed" or booking["payment"]["provider"] != "razorpay":
        return booking
    cur = await conn.execute(
        "select provider_ref from public.payments where id = %s", (booking["payment"]["id"],)
    )
    link_id = (await cur.fetchone())["provider_ref"]
    link = await rzp.fetch_link(link_id)
    if link.get("status") == "paid":
        payments = link.get("payments") or []
        pid = payments[-1].get("payment_id") if payments else None
        async with conn.transaction():
            if pid:
                await conn.execute(
                    "update public.payments set metadata = metadata || %s where id = %s",
                    (Jsonb({"razorpay_payment_id": pid}), booking["payment"]["id"]),
                )
            await _confirm(conn, booking_id, "razorpay", link_id)
        await booking_confirmed(conn, booking_id)
    return await load_booking(conn, booking_id, profile["id"])


@router.get("/payments/config")
async def payments_config() -> dict[str, Any]:
    return {"razorpay_enabled": rzp.enabled(), "test_mode": True}


# --- cancel / list ---------------------------------------------------------------


@router.post("/bookings/{booking_id}/cancel")
async def cancel_booking(booking_id: UUID, profile: Profile, conn: Conn) -> dict[str, Any]:
    now = datetime.now(UTC)
    async with conn.transaction():
        cur = await conn.execute(
            """select b.*, s.starts_at, p.provider, p.metadata as pay_meta
               from public.bookings b
               join public.shows s on s.id = b.show_id
               left join public.payments p on p.id = b.payment_id
               where b.id = %s and b.customer_id = %s for update of b""",
            (booking_id, profile["id"]),
        )
        b = await cur.fetchone()
        if not b:
            raise not_found("booking")
        if b["status"] == "pending":
            new_status = "cancelled"
        elif b["status"] == "confirmed":
            if not can_refund(b["starts_at"], now):
                raise AppError(
                    409, "too_late_to_cancel", "Tickets can be cancelled up to 24 hours before."
                )
            rp_id = (b["pay_meta"] or {}).get("razorpay_payment_id")
            if b["provider"] == "razorpay" and rp_id:
                await rzp.refund(rp_id)  # TEST MODE refund
            await conn.execute(
                "update public.payments set status = 'refunded' where id = %s", (b["payment_id"],)
            )
            new_status = "refunded"
        else:
            raise AppError(409, "booking_closed", "This booking is already closed.")
        await conn.execute(
            "update public.bookings set status = %s, cancelled_at = now() where id = %s",
            (new_status, booking_id),
        )
        await conn.execute(
            "update public.referral_earnings set status = 'cancelled' where booking_id = %s",
            (booking_id,),
        )
        if b["guide_booking_id"]:
            await conn.execute(
                "update public.guide_bookings set status = 'cancelled' where id = %s",
                (b["guide_booking_id"],),
            )
            await conn.execute(
                """update public.guide_slots set status = 'open'
                   where id = (select slot_id from public.guide_bookings where id = %s)""",
                (b["guide_booking_id"],),
            )
    return await load_booking(conn, booking_id, profile["id"])


@router.get("/bookings")
async def my_bookings(profile: Profile, conn: Conn) -> list[dict[str, Any]]:
    cur = await conn.execute(
        f"{BOOKING_SELECT} where b.customer_id = %s order by b.created_at desc", (profile["id"],)
    )
    return [shape_booking(r) for r in await cur.fetchall()]


@router.get("/bookings/{booking_id}")
async def get_booking(booking_id: UUID, profile: Profile, conn: Conn) -> dict[str, Any]:
    return await load_booking(conn, booking_id, profile["id"])
