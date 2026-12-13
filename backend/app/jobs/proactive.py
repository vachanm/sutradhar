"""Proactive agent behaviours (CLAUDE.md §6.5). Every job is idempotent (dedupe keys), so
running it every few minutes — or by hand from the dev tools — never repeats a message.
"""

import logging
from datetime import date, datetime, timedelta
from typing import Any
from uuid import UUID

from app.agent import actions
from app.agent.fmt import IST, rupees, when
from app.api import artist as artist_api
from app.core.security import Conn
from app.services.notify import notify, notify_nearby_customers

log = logging.getLogger(__name__)

UNSOLD_SHARE = 0.7  # propose a deal when less than 70% of seats are sold
DEAL_RADIUS_KM = 60
FOLLOW_UP_DAYS = (3, 7, 14)


def deal_price(price: int) -> int:
    """About 25% off, rounded down to a friendly number (₹400 → ₹300)."""
    step = 50 if price >= 200 else 10
    p = int(price * 0.75) // step * step
    return max(step, min(p, price - step))


async def artist_actor(conn: Conn, artist_id: UUID | str) -> dict[str, Any]:
    """The same dict the API builds for a signed-in artist."""
    cur = await conn.execute(
        """select p.*, a.id as artist_id from public.profiles p
           join public.artists a on a.profile_id = p.id where a.id = %s""",
        (artist_id,),
    )
    return await cur.fetchone()


# --- unsold seats → propose a last-minute deal -------------------------------------


async def unsold_seats(conn: Conn, now: datetime, window_h: float = 2) -> int:
    """Shows starting within `window_h` hours with < 70% sold: ask the artist about a deal."""
    cur = await conn.execute(
        """select s.id, s.title, s.price, s.starts_at, s.seats_total, s.artist_id,
                  st.seats_sold, v.name as venue
           from public.shows s
           join public.show_stats st on st.show_id = s.id
           join public.venues v on v.id = s.venue_id
           where s.status = 'published' and not s.deal_active
             and s.starts_at > %(now)s and s.starts_at <= %(now)s + make_interval(secs => %(win)s)
             and st.seats_sold < s.seats_total * %(share)s
             and s.price >= 100
             and not exists (select 1 from public.pending_actions pa
                             where pa.args->>'_key' = 'deal:' || s.id::text)
             -- one question at a time: wait until the artist answers the last deal offer
             and not exists (select 1 from public.pending_actions pa
                             where pa.artist_id = s.artist_id and pa.tool = 'offer_discount'
                               and pa.status = 'waiting')
           order by s.starts_at, s.created_at, s.id""",
        {"now": now, "win": int(window_h * 3600), "share": UNSOLD_SHARE},
    )
    proposed = 0
    asked: set[str] = set()
    for s in await cur.fetchall():
        if str(s["artist_id"]) in asked:
            continue
        asked.add(str(s["artist_id"]))
        artist = await artist_actor(conn, s["artist_id"])
        unsold = s["seats_total"] - s["seats_sold"]
        deal = deal_price(s["price"])
        lang = artist.get("language") or "en"
        summary = (
            f"{unsold} seats are still unsold for {s['title']} ({when(s['starts_at'])}). "
            f"Offer them at {rupees(deal)} instead of {rupees(s['price'])}?"
        )
        action = await actions.propose(
            conn,
            artist=artist,
            session_id=None,
            tool="offer_discount",
            args={"show_id": str(s["id"]), "deal_price": deal},
            summary=summary,
            rows=[
                {"key": "detail.when", "value": when(s["starts_at"])},
                {"key": "manage.seatsLeft", "value": str(unsold)},
                {"key": "host.ticketPrice", "value": rupees(s["price"])},
                {"key": "notify.dealPrice", "value": rupees(deal)},
            ],
            lang=lang,
            supersede_key=f"deal:{s['id']}",
        )
        await notify(
            conn,
            artist["id"],
            kind="agent",
            title="Unsold seats",
            body=summary,
            data={"url": "/home", "action_id": str(action["id"]), "show_id": str(s["id"])},
            dedupe_key=f"deal-ask:{s['id']}",
        )
        proposed += 1
    return proposed


async def announce_deal(conn: Conn, show_id: UUID | str) -> int:
    """After the artist said yes: tell customers browsing nearby."""
    cur = await conn.execute(
        """select s.id, s.title, s.price, s.deal_price, s.starts_at, s.seats_total,
                  st.seats_sold, a.profile_id,
                  extensions.st_y(v.location::extensions.geometry) as lat,
                  extensions.st_x(v.location::extensions.geometry) as lng
           from public.shows s join public.show_stats st on st.show_id = s.id
           join public.venues v on v.id = s.venue_id
           join public.artists a on a.id = s.artist_id
           where s.id = %s and s.deal_active""",
        (show_id,),
    )
    s = await cur.fetchone()
    if not s:
        return 0
    left = s["seats_total"] - s["seats_sold"]
    return await notify_nearby_customers(
        conn,
        lat=s["lat"],
        lng=s["lng"],
        radius_km=DEAL_RADIUS_KM,
        kind="deal",
        title="Last-minute deal near you",
        body=(
            f"{s['title']}, {when(s['starts_at'])}: {rupees(s['deal_price'])} instead of "
            f"{rupees(s['price'])}. {left} seats left."
        ),
        data={"url": f"/show/{s['id']}", "show_id": str(s["id"])},
        dedupe_prefix=f"deal:{s['id']}",
        exclude=[s["profile_id"]],
    )


# --- reminders -----------------------------------------------------------------------


async def show_reminders(conn: Conn, now: datetime) -> int:
    """Artists 24 h and 2 h before; customers 1 h before."""
    sent = 0
    cur = await conn.execute(
        """select s.id, s.title, s.starts_at, s.seats_total, st.seats_sold, a.profile_id,
                  v.name as venue
           from public.shows s join public.show_stats st on st.show_id = s.id
           join public.artists a on a.id = s.artist_id join public.venues v on v.id = s.venue_id
           where s.status = 'published' and s.starts_at > %(now)s
             and s.starts_at <= %(now)s + interval '24 hours'""",
        {"now": now},
    )
    for s in await cur.fetchall():
        soon = s["starts_at"] - now <= timedelta(hours=2)
        sold = f"{s['seats_sold']} of {s['seats_total']} seats sold."
        n = await notify(
            conn,
            s["profile_id"],
            kind="reminder",
            title="Your show starts soon" if soon else "Show in the next 24 hours",
            body=f"{s['title']}, {when(s['starts_at'])} at {s['venue']}. {sold}",
            data={"url": f"/manage/{s['id']}", "show_id": str(s["id"])},
            dedupe_key=f"remind{'2' if soon else '24'}:{s['id']}",
        )
        sent += bool(n)
    cur = await conn.execute(
        """select b.id, b.customer_id, b.qty, s.title, s.starts_at, v.name as venue
           from public.bookings b join public.shows s on s.id = b.show_id
           join public.venues v on v.id = s.venue_id
           where b.status = 'confirmed' and s.status = 'published'
             and s.starts_at > %(now)s and s.starts_at <= %(now)s + interval '1 hour'""",
        {"now": now},
    )
    for b in await cur.fetchall():
        n = await notify(
            conn,
            b["customer_id"],
            kind="reminder",
            title="Your show starts in an hour",
            body=f"{b['title']} at {b['venue']}, {when(b['starts_at'])}. Keep your ticket QR ready.",
            data={"url": f"/ticket/{b['id']}", "booking_id": str(b["id"])},
            dedupe_key=f"remind1:{b['id']}",
        )
        sent += bool(n)
    return sent


# --- payment follow-up on private bookings ---------------------------------------------


async def payment_followups(conn: Conn, today: date) -> int:
    """Organiser reminders on day 3, 7 and 14 after the event; day 14 also tells the artist.
    These follow the contract terms the artist already approved, so no new approval."""
    cur = await conn.execute(
        """select p.id, p.amount, p.payer_id, c.id as contract_id, c.event_date, c.artist_id,
                  r.organisation, af.name->>'en' as art_form, a.profile_id as artist_profile,
                  a.troupe_name,
                  coalesce((select max(day_after_event) from public.payment_reminders pr
                            where pr.payment_id = p.id), 0) as last_day
           from public.payments p
           join public.contracts c on c.id = p.contract_id
           join public.requests r on r.id = c.request_id
           join public.artists a on a.id = c.artist_id
           left join public.art_forms af on af.slug = r.art_form
           where p.type = 'balance' and p.status in ('created', 'pending')"""
    )
    sent = 0
    for p in await cur.fetchall():
        days = (today - p["event_date"]).days
        due = [d for d in FOLLOW_UP_DAYS if d <= days and d > p["last_day"]]
        if not due:
            continue
        step = max(due)  # never send a burst of old reminders at once
        what = f"the {p['art_form'] or 'performance'} by {p['troupe_name']}"
        msg = (
            f"Reminder: the balance of {rupees(p['amount'])} for {what} is {days} days overdue."
            if step < 14
            else f"Final reminder: {rupees(p['amount'])} for {what} is now {days} days overdue, "
            "as agreed in the signed contract."
        )
        await conn.execute(
            """insert into public.payment_reminders (payment_id, contract_id, day_after_event,
                 channel, message) values (%s, %s, %s, %s, %s)""",
            (p["id"], p["contract_id"], step, "push", msg),
        )
        await notify(
            conn,
            p["payer_id"],
            kind="payment",
            title="Payment due",
            body=msg,
            data={"url": "/profile", "payment_id": str(p["id"])},
            dedupe_key=f"payrem:{p['id']}:{step}",
        )
        if step >= 14:
            await conn.execute(
                """insert into public.payment_reminders (payment_id, contract_id, day_after_event,
                     channel, message) values (%s, %s, %s, 'escalation', %s)""",
                (
                    p["id"],
                    p["contract_id"],
                    step,
                    f"Escalated to the artist: {p['organisation'] or 'the organiser'} has not paid.",
                ),
            )
            await notify(
                conn,
                p["artist_profile"],
                kind="payment",
                title="Payment still not received",
                body=(
                    f"{p['organisation'] or 'The organiser'} still owes {rupees(p['amount'])}, "
                    f"{days} days after the event. We sent three reminders. Talk to Sutradhar "
                    "about what to do next."
                ),
                data={"url": "/earnings", "payment_id": str(p["id"])},
                dedupe_key=f"payesc:{p['id']}",
            )
        sent += 1
    return sent


# --- weekly summary --------------------------------------------------------------------


async def weekly_summary(conn: Conn, now: datetime) -> int:
    """Monday morning: last week's earnings and the week ahead, ready to be heard."""
    week = now.astimezone(IST).strftime("%G-W%V")
    cur = await conn.execute("select id from public.artists")
    sent = 0
    for r in await cur.fetchall():
        artist = await artist_actor(conn, r["id"])
        if not artist:
            continue
        d = await artist_api.dashboard(artist, conn, "en")
        wk = d["week"]
        body = (
            f"This week you earned {rupees(wk['earned'])} from {wk['tickets']} tickets. "
            f"You have {wk['upcoming']} shows coming up."
        )
        if d.get("balance"):
            body += f" {rupees(d['balance'])} is ready to pay out."
        n = await notify(
            conn,
            artist["id"],
            kind="summary",
            title="Your week with Sutradhar",
            body=body,
            data={"url": "/earnings"},
            dedupe_key=f"weekly:{r['id']}:{week}",
        )
        sent += bool(n)
    return sent


# --- event hooks -----------------------------------------------------------------------


async def booking_confirmed(conn: Conn, booking_id: UUID | str) -> None:
    """Tell the customer it's booked and the artist that seats sold; record any referral fee."""
    from app.api.extras import record_referral

    await record_referral(conn, booking_id)
    cur = await conn.execute(
        """select b.id, b.qty, b.customer_id, s.id as show_id, s.title, s.starts_at,
                  s.seats_total, st.seats_sold, a.profile_id as artist_profile,
                  coalesce(p.name, 'A guest') as who
           from public.bookings b join public.shows s on s.id = b.show_id
           join public.show_stats st on st.show_id = s.id
           join public.artists a on a.id = s.artist_id
           left join public.profiles p on p.id = b.customer_id
           where b.id = %s and b.status = 'confirmed'""",
        (booking_id,),
    )
    b = await cur.fetchone()
    if not b:
        return
    seats = f"{b['qty']} seat{'s' if b['qty'] != 1 else ''}"
    await notify(
        conn,
        b["customer_id"],
        kind="booking",
        title="Booking confirmed",
        body=f"{seats} for {b['title']}, {when(b['starts_at'])}. Your ticket is ready.",
        data={"url": f"/ticket/{b['id']}", "booking_id": str(b["id"])},
        dedupe_key=f"booked:{b['id']}",
    )
    await notify(
        conn,
        b["artist_profile"],
        kind="booking",
        title="New booking",
        body=(
            f"{b['who']} booked {seats} for {b['title']}. "
            f"{b['seats_sold']} of {b['seats_total']} seats sold."
        ),
        data={"url": f"/manage/{b['show_id']}", "show_id": str(b["show_id"])},
        dedupe_key=f"newbooking:{b['id']}",
    )


async def show_cancelled(conn: Conn, show_id: UUID | str) -> int:
    """Recovery: tell every ticket holder, confirm the refund, suggest the nearest show of the
    same art form instead. (Private bookings get substitute troupes in Phase 7.)"""
    cur = await conn.execute(
        """select s.title, s.art_form, s.starts_at, v.location from public.shows s
           join public.venues v on v.id = s.venue_id where s.id = %s""",
        (show_id,),
    )
    s = await cur.fetchone()
    if not s:
        return 0
    cur = await conn.execute(
        """select s2.id, s2.title, s2.starts_at from public.shows s2
           join public.venues v2 on v2.id = s2.venue_id
           where s2.art_form = %s and s2.status = 'published' and s2.id <> %s
             and s2.starts_at > now()
           order by extensions.st_distance(v2.location, %s), s2.starts_at limit 1""",
        (s["art_form"], show_id, s["location"]),
    )
    alt = await cur.fetchone()
    cur = await conn.execute(
        """select b.id, b.customer_id, b.amount from public.bookings b
           where b.show_id = %s and b.status = 'refunded'""",
        (show_id,),
    )
    told = 0
    for b in await cur.fetchall():
        body = f"{s['title']} ({when(s['starts_at'])}) was cancelled by the artists. "
        body += f"Your {rupees(b['amount'])} is refunded (test mode)."
        data: dict[str, Any] = {"url": "/tickets", "booking_id": str(b["id"])}
        if alt:
            body += f" Another show you may like: {alt['title']}, {when(alt['starts_at'])}."
            data = {"url": f"/show/{alt['id']}", "show_id": str(alt["id"])}
        if await notify(
            conn,
            b["customer_id"],
            kind="cancel",
            title="Show cancelled",
            body=body,
            data=data,
            dedupe_key=f"cancelled:{b['id']}",
        ):
            told += 1
    return told
