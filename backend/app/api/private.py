"""Private bookings (CLAUDE.md §5.1 organiser flow, §5.2 requests inbox + contracts, §6.5).

request → artists' inboxes → quote (accept at budget = deal; counter = organiser decides)
→ contract (artist: read aloud, Yes + OTP) → organiser signs → advance (TEST MODE) → balance
(+ day 3/7/14 follow-ups from app.jobs) — and recovery with substitute troupes if artists cancel.
"""

import contextlib
import hashlib
import hmac
import json
import time as _time
from datetime import date, datetime, time
from typing import Any, Literal
from uuid import UUID

from fastapi import APIRouter, Request
from fastapi.responses import Response
from psycopg.types.json import Jsonb
from pydantic import BaseModel, Field

from app.agent import actions
from app.agent.fmt import IST, rupees
from app.core.config import get_settings
from app.core.errors import AppError, not_found
from app.core.security import Artist, Conn, Profile
from app.services import contracts as cdoc
from app.services import otp
from app.services import payments_razorpay as rzp
from app.services.notify import notify
from app.voice.translate import translate

router = APIRouter(tags=["private bookings"])

MAX_RECIPIENTS = 10
SUBSTITUTES = 3


def _j(v: Any) -> Any:
    return json.loads(json.dumps(v, default=str))


async def _audit(conn: Conn, actor: Any, action: str, data: dict[str, Any]) -> None:
    await conn.execute(
        "insert into public.audit_log (actor_id, action, data) values (%s, %s, %s)",
        (actor, action, Jsonb(_j(data))),
    )


async def _artist_actor(conn: Conn, artist_id: Any) -> dict[str, Any]:
    cur = await conn.execute(
        """select p.*, a.id as artist_id, a.troupe_name, a.troupe_size from public.profiles p
           join public.artists a on a.profile_id = p.id where a.id = %s""",
        (artist_id,),
    )
    return await cur.fetchone()


async def complete_terms(conn: Conn, c: dict[str, Any]) -> dict[str, Any]:
    """Contracts from older data may lack some term keys: fill them from the request."""
    t = c.get("terms") or {}
    if all(
        k in t
        for k in ("organiser", "troupe", "art_form", "fee", "advance", "balance", "event_date")
    ):
        return c
    cur = await conn.execute("select * from public.requests where id = %s", (c["request_id"],))
    r = await cur.fetchone()
    artist = await _artist_actor(conn, c["artist_id"])
    base = cdoc.build_terms(
        request=r,
        artist=artist,
        art_form_name=await _art_name(conn, r["art_form"]),
        fee=c["fee"],
        advance_percent=c["advance_percent"],
    )
    return {**c, "terms": {**base, **t}}


async def _art_name(conn: Conn, slug: str | None) -> str:
    if not slug:
        return "folk"
    cur = await conn.execute(
        "select name->>'en' as n from public.art_forms where slug = %s", (slug,)
    )
    r = await cur.fetchone()
    return r["n"] if r else slug


# --- views -------------------------------------------------------------------------------


async def request_view(
    conn: Conn, request_id: UUID | str, *, artist_id: Any = None, lang: str | None = None
) -> dict[str, Any]:
    """Everything about one request, for its organiser or for an invited artist."""
    cur = await conn.execute(
        """select r.*, af.name->>'en' as art_form_name, af.icon as art_form_icon,
                  p.name as organiser_name,
                  extensions.st_y(r.location::extensions.geometry) as lat,
                  extensions.st_x(r.location::extensions.geometry) as lng,
                  (select count(*) from public.request_recipients rr where rr.request_id = r.id)::int
                    as sent_to
           from public.requests r
           left join public.art_forms af on af.slug = r.art_form
           join public.profiles p on p.id = r.organiser_id
           where r.id = %s""",
        (request_id,),
    )
    r = await cur.fetchone()
    if not r:
        raise not_found("request")
    out = {k: v for k, v in r.items() if k != "location"}
    cur = await conn.execute(
        """select q.id, q.artist_id, q.amount, q.advance_percent, q.message, q.status, q.created_at,
                  a.troupe_name, a.verified, a.art_forms, ar.rating, ar.reviews
           from public.quotes q join public.artists a on a.id = q.artist_id
           left join public.artist_ratings ar on ar.artist_id = q.artist_id
           where q.request_id = %s and (%s::uuid is null or q.artist_id = %s)
           order by q.created_at""",
        (request_id, artist_id, artist_id),
    )
    out["quotes"] = await cur.fetchall()
    cur = await conn.execute(
        """select c.* from public.contracts c where c.request_id = %s
             and (%s::uuid is null or c.artist_id = %s)
           order by c.created_at desc limit 1""",
        (request_id, artist_id, artist_id),
    )
    c = await cur.fetchone()
    out["contract"] = None
    if c:
        c = await complete_terms(conn, c)
        cur = await conn.execute(
            """select id, type, amount, status, due_date, paid_at, provider from public.payments
               where contract_id = %s order by case type when 'advance' then 0 else 1 end""",
            (c["id"],),
        )
        pays = await cur.fetchall()
        cur = await conn.execute(
            """select day_after_event, channel, message, sent_at from public.payment_reminders
               where contract_id = %s order by sent_at""",
            (c["id"],),
        )
        reminders = await cur.fetchall()
        cur = await conn.execute(
            """select id from public.pending_actions where tool = 'confirm_contract'
                 and status = 'waiting' and args->>'contract_id' = %s
               order by created_at desc limit 1""",
            (str(c["id"]),),
        )
        pa = await cur.fetchone()
        summary = cdoc.plain_summary(c["terms"])
        local = summary
        if lang and lang != "en":
            with contextlib.suppress(AppError):
                local = await translate(summary, lang)
        out["contract"] = {
            **c,
            "summary": summary,
            "summary_local": local,
            "payments": pays,
            "reminders": reminders,
            "pending_action_id": pa["id"] if pa else None,
        }
    if artist_id:
        cur = await conn.execute(
            "select status from public.request_recipients where request_id = %s and artist_id = %s",
            (request_id, artist_id),
        )
        rr = await cur.fetchone()
        out["my_status"] = rr["status"] if rr else None
        # Personal data stays private until both have signed.
        if not (c and c["status"] in ("signed", "completed")):
            out["details"] = {k: v for k, v in (out["details"] or {}).items() if k != "phone"}
    return _j(out)


# --- organiser: create a request ------------------------------------------------------------


class RequestIn(BaseModel):
    event_type: str = Field(min_length=2, max_length=80)
    organisation: str | None = Field(default=None, max_length=120)
    contact_name: str | None = Field(default=None, max_length=80)
    art_form: str | None = None
    event_date: date
    start_time: time | None = None
    duration_min: int = Field(default=60, gt=0, le=600)
    audience_size: int | None = Field(default=None, gt=0, le=100_000)
    budget: int = Field(ge=0, le=10_000_000)
    location_text: str | None = Field(default=None, max_length=200)
    lat: float | None = Field(default=None, ge=-90, le=90)
    lng: float | None = Field(default=None, ge=-180, le=180)
    notes: str | None = Field(default=None, max_length=1000)


async def match_artists(
    conn: Conn, *, art_form: str | None, lat: float | None, lng: float | None,
    exclude: list[Any], limit: int = MAX_RECIPIENTS,
) -> list[dict[str, Any]]:  # fmt: skip
    """Artists of that art form whose travel radius covers the place (nearest first)."""
    has = lat is not None and lng is not None
    params = {
        "af": art_form,
        "has": has,
        "lat": lat,
        "lng": lng,
        "ex": [str(x) for x in exclude],
        "n": limit,
    }
    dist = "case when %(has)s and a.home_location is not null then extensions.st_distance(a.home_location, public.geo_point(%(lat)s, %(lng)s)) end"
    cur = await conn.execute(
        f"""select a.id, a.profile_id, a.troupe_name, {dist} / 1000.0 as km
            from public.artists a
            where not (a.id::text = any(%(ex)s)) and not (a.profile_id::text = any(%(ex)s))
              and (%(af)s::text is null or %(af)s = any(a.art_forms))
              and (not %(has)s or a.home_location is null
                   or {dist} <= greatest(a.travel_radius_km, 25) * 1000)
            order by km nulls last limit %(n)s""",
        params,
    )
    rows = await cur.fetchall()
    if not rows and art_form:  # nobody in range: the nearest troupes of that art form
        cur = await conn.execute(
            f"""select a.id, a.profile_id, a.troupe_name, {dist} / 1000.0 as km from public.artists a
                where %(af)s = any(a.art_forms) and not (a.id::text = any(%(ex)s))
                  and not (a.profile_id::text = any(%(ex)s))
                order by km nulls last limit 5""",
            params,
        )
        rows = await cur.fetchall()
    return rows


async def _invite(conn: Conn, request: dict[str, Any], artist_ids: list[Any]) -> int:
    name = await _art_name(conn, request["art_form"])
    n = 0
    for aid in artist_ids:
        cur = await conn.execute(
            """insert into public.request_recipients (request_id, artist_id) values (%s, %s)
               on conflict do nothing returning artist_id""",
            (request["id"], aid),
        )
        if not await cur.fetchone():
            continue
        a = await _artist_actor(conn, aid)
        when = date.fromisoformat(str(request["event_date"]))
        await notify(
            conn,
            a["id"],
            kind="agent",
            title="New booking request",
            body=(
                f"{request['organisation'] or 'An organiser'} wants a {name} performance on "
                f"{when:%d %b} for {request['audience_size'] or 'their'} people. "
                f"Budget {rupees(request['budget'] or 0)}. Accept, counter or decline?"
            ),
            data={"url": f"/inbox/{request['id']}", "request_id": str(request["id"])},
            dedupe_key=f"request:{request['id']}:{aid}",
        )
        n += 1
    return n


@router.post("/requests", status_code=201)
async def create_request(body: RequestIn, profile: Profile, conn: Conn) -> dict[str, Any]:
    if body.event_date <= datetime.now(IST).date():
        raise AppError(400, "date_in_past", "Choose a date from tomorrow onwards.")
    if body.art_form:
        cur = await conn.execute("select 1 from public.art_forms where slug = %s", (body.art_form,))
        if not await cur.fetchone():
            raise AppError(400, "unknown_art_form", "Pick an art form from the list.")
    has = body.lat is not None and body.lng is not None
    details = {k: v for k, v in {"duration_min": body.duration_min, "notes": body.notes,
                                  "contact_name": body.contact_name or profile.get("name"),
                                  "phone": profile.get("phone")}.items() if v}  # fmt: skip
    cur = await conn.execute(
        """insert into public.requests (organiser_id, organisation, event_type, art_form, event_date,
             start_time, audience_size, budget, location_text, location, details)
           values (%(o)s, %(org)s, %(et)s, %(af)s, %(d)s, %(t)s, %(aud)s, %(b)s, %(lt)s,
                   case when %(has)s then public.geo_point(%(lat)s, %(lng)s) end, %(det)s)
           returning *""",
        {
            "o": profile["id"], "org": body.organisation, "et": body.event_type, "af": body.art_form,
            "d": body.event_date, "t": body.start_time, "aud": body.audience_size, "b": body.budget,
            "lt": body.location_text, "has": has, "lat": body.lat, "lng": body.lng,
            "det": Jsonb(details),
        },
    )  # fmt: skip
    req = await cur.fetchone()
    artists = await match_artists(
        conn, art_form=body.art_form, lat=body.lat, lng=body.lng, exclude=[profile["id"]]
    )
    sent = await _invite(conn, req, [a["id"] for a in artists])
    await _audit(conn, profile["id"], "request.create", {"request_id": req["id"], "sent_to": sent})
    return await request_view(conn, req["id"])


@router.get("/requests")
async def my_requests(profile: Profile, conn: Conn) -> list[dict[str, Any]]:
    cur = await conn.execute(
        """select r.id, r.organisation, r.event_type, r.event_date, r.budget, r.status,
                  af.name->>'en' as art_form_name, af.icon as art_form_icon,
                  (select count(*) from public.quotes q where q.request_id = r.id
                     and q.status = 'pending')::int as quotes_waiting,
                  (select c.status from public.contracts c where c.request_id = r.id
                     order by c.created_at desc limit 1) as contract_status
           from public.requests r left join public.art_forms af on af.slug = r.art_form
           where r.organiser_id = %s order by r.event_date desc""",
        (profile["id"],),
    )
    return _j(await cur.fetchall())


async def _own_request(conn: Conn, request_id: UUID, profile: dict[str, Any]) -> dict[str, Any]:
    cur = await conn.execute(
        "select * from public.requests where id = %s and organiser_id = %s",
        (request_id, profile["id"]),
    )
    r = await cur.fetchone()
    if not r:
        raise not_found("request")
    return r


@router.get("/requests/{request_id}")
async def get_request(
    request_id: UUID, profile: Profile, conn: Conn, lang: str | None = None
) -> dict[str, Any]:
    await _own_request(conn, request_id, profile)
    return await request_view(conn, request_id, lang=lang)


@router.post("/requests/{request_id}/cancel")
async def cancel_request(request_id: UUID, profile: Profile, conn: Conn) -> dict[str, Any]:
    r = await _own_request(conn, request_id, profile)
    if r["status"] in ("contracted", "closed", "cancelled"):
        raise AppError(409, "request_closed", "This request can no longer be cancelled here.")
    await conn.execute(
        "update public.requests set status = 'cancelled' where id = %s", (request_id,)
    )
    await conn.execute(
        "update public.quotes set status = 'withdrawn' where request_id = %s and status = 'pending'",
        (request_id,),
    )
    await _audit(conn, profile["id"], "request.cancel", {"request_id": request_id})
    return await request_view(conn, request_id)


class InviteIn(BaseModel):
    artist_id: UUID


@router.post("/requests/{request_id}/invite")
async def invite_substitute(
    request_id: UUID, body: InviteIn, profile: Profile, conn: Conn
) -> dict[str, Any]:
    """Recovery: the organiser accepts a suggested substitute troupe."""
    r = await _own_request(conn, request_id, profile)
    subs = (r["details"] or {}).get("substitutes", [])
    if str(body.artist_id) not in [s["artist_id"] for s in subs]:
        raise AppError(400, "not_suggested", "Pick one of the suggested troupes.")
    await _invite(conn, r, [body.artist_id])
    details = {
        **r["details"],
        "substitutes": [s for s in subs if s["artist_id"] != str(body.artist_id)],
    }
    await conn.execute(
        "update public.requests set details = %s, status = 'open' where id = %s",
        (Jsonb(details), request_id),
    )
    await _audit(
        conn,
        profile["id"],
        "request.invite_substitute",
        {"request_id": request_id, "artist_id": body.artist_id},
    )
    return await request_view(conn, request_id)


# --- artist: quote / accept / decline ------------------------------------------------------


async def _artist_request(
    conn: Conn, artist: dict[str, Any], request_id: Any, lock: bool = False
) -> dict[str, Any]:
    cur = await conn.execute(
        """select r.* from public.requests r join public.request_recipients rr on rr.request_id = r.id
           where r.id = %s and rr.artist_id = %s"""
        + (" for update of r" if lock else ""),
        (request_id, artist["artist_id"]),
    )
    r = await cur.fetchone()
    if not r:
        raise not_found("request")
    return r


async def artist_quote(
    conn: Conn,
    artist: dict[str, Any],
    request_id: Any,
    *,
    amount: int | None = None,
    advance_percent: int = 30,
    message: str | None = None,
    via: str = "tap",
) -> dict[str, Any]:
    """Accepting at (or under) the organiser's budget is a deal → contract at once.
    A higher counter-offer waits for the organiser."""
    r = await _artist_request(conn, artist, request_id, lock=True)
    troupe = (await _artist_actor(conn, artist["artist_id"]))["troupe_name"]
    if r["status"] not in ("open", "quoted"):
        raise AppError(409, "request_closed", "This request is no longer open.")
    if r["event_date"] < datetime.now(IST).date():
        raise AppError(409, "request_closed", "This event date has passed.")
    amount = amount if amount is not None else (r["budget"] or 0)
    if amount <= 0:
        raise AppError(400, "amount_needed", "Say how much you would charge.")
    advance_percent = max(0, min(100, advance_percent))
    await conn.execute(
        """update public.quotes set status = 'withdrawn'
           where request_id = %s and artist_id = %s and status = 'pending'""",
        (request_id, artist["artist_id"]),
    )
    deal = r["budget"] is not None and amount <= r["budget"]
    cur = await conn.execute(
        """insert into public.quotes (request_id, artist_id, amount, advance_percent, message, status)
           values (%s, %s, %s, %s, %s, %s) returning *""",
        (
            request_id,
            artist["artist_id"],
            amount,
            advance_percent,
            message,
            "accepted" if deal else "pending",
        ),
    )
    q = await cur.fetchone()
    await conn.execute(
        "update public.request_recipients set status = 'quoted', updated_at = now() where request_id = %s and artist_id = %s",
        (request_id, artist["artist_id"]),
    )
    await _audit(
        conn,
        artist["id"],
        "request.quote",
        {"request_id": request_id, "quote_id": q["id"], "amount": amount, "deal": deal, "via": via},
    )
    contract = None
    if deal:
        await conn.execute(
            "update public.requests set status = 'accepted' where id = %s", (request_id,)
        )
        await conn.execute(
            "update public.quotes set status = 'declined' where request_id = %s and status = 'pending'",
            (request_id,),
        )
        contract = await start_contract(conn, q)
    else:
        await conn.execute(
            "update public.requests set status = 'quoted' where id = %s", (request_id,)
        )
        await notify(
            conn,
            r["organiser_id"],
            kind="booking",
            title="Quote received",
            body=(
                f"{troupe} can perform for {rupees(amount)} "
                f"(your budget {rupees(r['budget'] or 0)})." + (f" “{message}”" if message else "")
            ),
            data={"url": f"/my-requests/{request_id}", "request_id": str(request_id)},
            dedupe_key=f"quote:{q['id']}",
        )
    return {"quote": _j(q), "deal": deal, "contract_id": str(contract["id"]) if contract else None}


async def artist_decline(
    conn: Conn, artist: dict[str, Any], request_id: Any, via: str = "tap"
) -> dict[str, Any]:
    await _artist_request(conn, artist, request_id)
    await conn.execute(
        "update public.request_recipients set status = 'declined', updated_at = now() where request_id = %s and artist_id = %s",
        (request_id, artist["artist_id"]),
    )
    await conn.execute(
        "update public.quotes set status = 'withdrawn' where request_id = %s and artist_id = %s and status = 'pending'",
        (request_id, artist["artist_id"]),
    )
    await _audit(conn, artist["id"], "request.decline", {"request_id": request_id, "via": via})
    return {"declined": True}


# --- contracts ---------------------------------------------------------------------------------


async def start_contract(conn: Conn, quote: dict[str, Any]) -> dict[str, Any]:
    """Draft the agreement and ask the artist to sign it (read aloud, Yes + OTP)."""
    cur = await conn.execute("select * from public.contracts where quote_id = %s", (quote["id"],))
    existing = await cur.fetchone()
    if existing:
        return existing
    cur = await conn.execute("select * from public.requests where id = %s", (quote["request_id"],))
    r = await cur.fetchone()
    artist = await _artist_actor(conn, quote["artist_id"])
    terms = cdoc.build_terms(
        request=r,
        artist=artist,
        art_form_name=await _art_name(
            conn, r["art_form"] or (await _artist_forms(conn, artist))[0]
        ),
        fee=quote["amount"],
        advance_percent=quote["advance_percent"],
    )
    cur = await conn.execute(
        """insert into public.contracts (quote_id, request_id, artist_id, organiser_id, terms,
             event_date, fee, advance_percent, balance_due_date, status)
           values (%s, %s, %s, %s, %s, %s, %s, %s, %s, 'draft') returning *""",
        (quote["id"], r["id"], quote["artist_id"], r["organiser_id"], Jsonb(terms), r["event_date"],
         quote["amount"], quote["advance_percent"], r["event_date"]),
    )  # fmt: skip
    c = await cur.fetchone()
    await conn.execute(
        "update public.contracts set pdf_url = %s where id = %s",
        (f"/contracts/{c['id']}/pdf", c["id"]),
    )
    summary = cdoc.plain_summary(terms)
    action = await actions.propose(
        conn,
        artist=artist,
        session_id=None,
        tool="confirm_contract",
        args={"contract_id": str(c["id"]), "request_id": str(r["id"])},
        summary=summary,
        rows=[
            {"key": "contract.organiser", "value": terms["organiser"]},
            {"key": "detail.when", "value": cdoc._when(terms)},
            {"key": "contract.fee", "value": rupees(terms["fee"])},
            {
                "key": "contract.advance",
                "value": f"{rupees(terms['advance'])} ({terms['advance_percent']}%)",
            },
        ],
        lang=artist.get("language") or "en",
        amount=terms["fee"],
        requires_otp=True,
        supersede_key=f"contract:{c['id']}",
    )
    await notify(
        conn,
        artist["id"],
        kind="agent",
        title="Contract ready to sign",
        body=f"Booking with {terms['organiser']} for {rupees(terms['fee'])}. Listen to it and sign with Yes and a code.",
        data={"url": f"/inbox/{r['id']}", "action_id": str(action["id"])},
        dedupe_key=f"contract-ready:{c['id']}",
    )
    await notify(
        conn,
        r["organiser_id"],
        kind="booking",
        title="Your booking is accepted",
        body=f"{artist['troupe_name']} accepted for {rupees(terms['fee'])}. They are signing the contract now.",
        data={"url": f"/my-requests/{r['id']}", "request_id": str(r["id"])},
        dedupe_key=f"accepted:{c['id']}",
    )
    return c


async def _artist_forms(conn: Conn, artist: dict[str, Any]) -> list[str]:
    cur = await conn.execute(
        "select art_forms from public.artists where id = %s", (artist["artist_id"],)
    )
    return (await cur.fetchone())["art_forms"] or ["kalaripayattu"]


async def accept_quote(conn: Conn, profile: dict[str, Any], quote_id: UUID) -> dict[str, Any]:
    cur = await conn.execute(
        """select q.* from public.quotes q join public.requests r on r.id = q.request_id
           where q.id = %s and r.organiser_id = %s for update of q""",
        (quote_id, profile["id"]),
    )
    q = await cur.fetchone()
    if not q:
        raise not_found("quote")
    if q["status"] != "pending":
        raise AppError(409, "quote_closed", "This quote can no longer be accepted.")
    await conn.execute("update public.quotes set status = 'accepted' where id = %s", (quote_id,))
    await conn.execute(
        "update public.quotes set status = 'declined' where request_id = %s and status = 'pending'",
        (q["request_id"],),
    )
    await conn.execute(
        "update public.requests set status = 'accepted' where id = %s", (q["request_id"],)
    )
    await _audit(conn, profile["id"], "quote.accept", {"quote_id": quote_id})
    await start_contract(conn, {**q, "status": "accepted"})
    return await request_view(conn, q["request_id"])


@router.post("/quotes/{quote_id}/accept")
async def accept_quote_route(quote_id: UUID, profile: Profile, conn: Conn) -> dict[str, Any]:
    async with conn.transaction():
        return await accept_quote(conn, profile, quote_id)


@router.post("/quotes/{quote_id}/decline")
async def decline_quote(quote_id: UUID, profile: Profile, conn: Conn) -> dict[str, Any]:
    cur = await conn.execute(
        """update public.quotes q set status = 'declined' from public.requests r
           where q.id = %s and r.id = q.request_id and r.organiser_id = %s and q.status = 'pending'
           returning q.request_id, q.artist_id""",
        (quote_id, profile["id"]),
    )
    q = await cur.fetchone()
    if not q:
        raise not_found("quote")
    a = await _artist_actor(conn, q["artist_id"])
    await notify(conn, a["id"], kind="booking", title="Quote not accepted",
                 body="The organiser chose not to take your quote this time.",
                 data={"url": f"/inbox/{q['request_id']}"}, dedupe_key=f"quote-declined:{quote_id}")  # fmt: skip
    return await request_view(conn, q["request_id"])


async def _contract(conn: Conn, contract_id: Any, lock: bool = False) -> dict[str, Any]:
    cur = await conn.execute(
        "select * from public.contracts where id = %s" + (" for update" if lock else ""),
        (contract_id,),
    )
    c = await cur.fetchone()
    if not c:
        raise not_found("contract")
    return await complete_terms(conn, c)


async def artist_sign(
    conn: Conn, artist: dict[str, Any], contract_id: Any, *, via: str
) -> dict[str, Any]:
    """Called only after the artist said Yes AND entered the OTP."""
    c = await _contract(conn, contract_id, lock=True)
    if str(c["artist_id"]) != str(artist["artist_id"]):
        raise not_found("contract")
    if c["status"] != "draft":
        return {"signed": True, "status": c["status"]}
    await conn.execute(
        """update public.contracts set artist_confirmed_at = now(), otp_verified = true,
             status = 'artist_signed' where id = %s""",
        (contract_id,),
    )
    await _audit(
        conn,
        artist["id"],
        "contract.artist_sign",
        {"contract_id": contract_id, "otp": True, "via": via},
    )
    await notify(
        conn,
        c["organiser_id"],
        kind="booking",
        title="Contract signed by the artists",
        body=f"{c['terms']['troupe']} signed. Please read and sign the contract, then pay the advance of {rupees(c['terms']['advance'])}.",
        data={"url": f"/my-requests/{c['request_id']}", "request_id": str(c["request_id"])},
        dedupe_key=f"artist-signed:{contract_id}",
    )
    return {"signed": True, "status": "artist_signed", "contract_id": str(contract_id)}


@router.post("/contracts/{contract_id}/sign")
async def organiser_sign(contract_id: UUID, profile: Profile, conn: Conn) -> dict[str, Any]:
    async with conn.transaction():
        c = await _contract(conn, contract_id, lock=True)
        if str(c["organiser_id"]) != str(profile["id"]):
            raise not_found("contract")
        if c["status"] == "draft":
            raise AppError(409, "artist_not_signed", "The artists have not signed yet.")
        if c["status"] != "artist_signed":
            return await request_view(conn, c["request_id"])
        await conn.execute(
            "update public.contracts set organiser_confirmed_at = now(), status = 'signed' where id = %s",
            (contract_id,),
        )
        await conn.execute(
            "update public.requests set status = 'contracted' where id = %s", (c["request_id"],)
        )
        adv, bal = cdoc.split(c["fee"], c["advance_percent"])
        today = datetime.now(IST).date()
        for kind, amount, status, due in (
            ("advance", adv, "created", today),
            ("balance", bal, "pending", c["event_date"]),
        ):
            if amount > 0:
                await conn.execute(
                    """insert into public.payments (type, amount, status, provider, test_mode, payer_id,
                         payee_artist_id, contract_id, due_date) values (%s, %s, %s, 'mock', true, %s, %s, %s, %s)""",
                    (kind, amount, status, profile["id"], c["artist_id"], contract_id, due),
                )
        await _audit(conn, profile["id"], "contract.organiser_sign", {"contract_id": contract_id})
    a = await _artist_actor(conn, c["artist_id"])
    await notify(conn, a["id"], kind="booking", title="Contract fully signed",
                 body=f"{c['terms']['organiser']} signed too. The advance of {rupees(adv)} is on its way.",
                 data={"url": f"/inbox/{c['request_id']}"}, dedupe_key=f"signed:{contract_id}")  # fmt: skip
    return await request_view(conn, c["request_id"])


async def contract_payment_paid(conn: Conn, payment_id: Any, provider: str, ref: str) -> None:
    cur = await conn.execute(
        """update public.payments set status = 'paid', paid_at = now(), provider = %s,
             provider_ref = coalesce(%s, provider_ref)
           where id = %s and status <> 'paid' returning *""",
        (provider, ref, payment_id),
    )
    p = await cur.fetchone()
    if not p:
        return
    c = await _contract(conn, p["contract_id"])
    if p["type"] == "balance":
        await conn.execute(
            "update public.contracts set status = 'completed' where id = %s", (c["id"],)
        )
    a = await _artist_actor(conn, c["artist_id"])
    await notify(
        conn,
        a["id"],
        kind="payment",
        title="Advance received" if p["type"] == "advance" else "Balance received",
        body=f"{rupees(p['amount'])} received from {c['terms']['organiser']} (test mode).",
        data={"url": f"/inbox/{c['request_id']}"},
        dedupe_key=f"paid:{payment_id}",
    )


async def _contract_payment(
    conn: Conn, contract_id: UUID, kind: str, profile: dict[str, Any]
) -> dict[str, Any]:
    cur = await conn.execute(
        """select p.*, c.request_id from public.payments p join public.contracts c on c.id = p.contract_id
           where p.contract_id = %s and p.type = %s and c.organiser_id = %s""",
        (contract_id, kind, profile["id"]),
    )
    p = await cur.fetchone()
    if not p:
        raise not_found("payment")
    if kind == "balance":
        cur = await conn.execute(
            "select status from public.payments where contract_id = %s and type = 'advance'",
            (contract_id,),
        )
        adv = await cur.fetchone()
        if adv and adv["status"] != "paid":
            raise AppError(409, "advance_first", "Pay the advance first.")
    return p


class PayIn(BaseModel):
    kind: Literal["advance", "balance"]


@router.post("/contracts/{contract_id}/pay/mock")
async def pay_contract_mock(
    contract_id: UUID, body: PayIn, profile: Profile, conn: Conn
) -> dict[str, Any]:
    """TEST MODE in-app payment of the advance or balance."""
    p = await _contract_payment(conn, contract_id, body.kind, profile)
    if p["status"] != "paid":
        await contract_payment_paid(conn, p["id"], "mock", f"mock_{str(p['id'])[:12]}")
    return await request_view(conn, p["request_id"])


class PayRzpIn(PayIn):
    return_url: str = Field(min_length=5, max_length=500)


@router.post("/contracts/{contract_id}/pay/razorpay")
async def pay_contract_razorpay(
    contract_id: UUID, body: PayRzpIn, request: Request, profile: Profile, conn: Conn
) -> dict[str, Any]:
    """Razorpay TEST payment link (same callback as tickets)."""
    from app.api.bookings import _safe_return_url

    if not rzp.enabled():
        raise AppError(503, "payments_unavailable", "Online payment is not available right now.")
    p = await _contract_payment(conn, contract_id, body.kind, profile)
    if p["status"] == "paid":
        return {"already_paid": True}
    link = await rzp.create_link(
        amount_rupees=p["amount"],
        reference_id=f"ct_{str(p['id']).replace('-', '')[:20]}_{int(_time.time())}",
        description=f"{body.kind.title()} for a private performance (TEST MODE)",
        callback_url=str(request.url_for("razorpay_callback")),
        customer_name=profile.get("name"),
        customer_phone=profile.get("phone"),
    )
    await conn.execute(
        """update public.payments set provider = 'razorpay', status = 'pending', provider_ref = %s,
             metadata = metadata || %s where id = %s""",
        (
            link["id"],
            Jsonb(
                {"return_url": _safe_return_url(body.return_url), "short_url": link["short_url"]}
            ),
            p["id"],
        ),
    )
    return {"url": link["short_url"], "payment_link_id": link["id"], "test_mode": True}


# --- contract PDF (private: short-lived signed link) -------------------------------------------


def _sig(contract_id: str, exp: int) -> str:
    key = get_settings().app_jwt_secret.encode()
    return hmac.new(key, f"pdf:{contract_id}:{exp}".encode(), hashlib.sha256).hexdigest()[:32]


@router.get("/contracts/{contract_id}/pdf-link")
async def pdf_link(
    contract_id: UUID, request: Request, profile: Profile, conn: Conn
) -> dict[str, Any]:
    c = await _contract(conn, contract_id)
    allowed = {str(c["organiser_id"])}
    a = await _artist_actor(conn, c["artist_id"])
    allowed.add(str(a["id"]))
    if str(profile["id"]) not in allowed:
        raise not_found("contract")
    exp = int(_time.time()) + 3600
    url = str(request.url_for("contract_pdf", contract_id=str(contract_id)))
    return {"url": f"{url}?exp={exp}&sig={_sig(str(contract_id), exp)}", "expires_in": 3600}


@router.get("/contracts/{contract_id}/pdf", name="contract_pdf")
async def contract_pdf(contract_id: UUID, conn: Conn, exp: int = 0, sig: str = "") -> Response:
    if exp < _time.time() or not hmac.compare_digest(sig, _sig(str(contract_id), exp)):
        raise AppError(403, "link_expired", "This link has expired. Open the contract again.")
    c = await _contract(conn, contract_id)
    return Response(
        cdoc.render_pdf(c),
        media_type="application/pdf",
        headers={
            "Content-Disposition": f'inline; filename="sutradhar-agreement-{str(contract_id)[:8]}.pdf"'
        },
    )


# --- artist inbox --------------------------------------------------------------------------------


@router.get("/artist/requests")
async def artist_inbox(
    artist: Artist, conn: Conn, box: Literal["new", "active", "past"] = "new"
) -> list[dict[str, Any]]:
    where = {
        "new": "rr.status in ('new', 'seen', 'quoted') and r.status in ('open', 'quoted') and r.event_date >= %(today)s",
        "active": "c.status in ('draft', 'artist_signed', 'signed') or (c.status = 'completed' and r.event_date >= %(today)s - 30) or exists (select 1 from public.payments p where p.contract_id = c.id and p.type = 'balance' and p.status in ('created', 'pending'))",
        "past": "(rr.status = 'declined' or r.status in ('cancelled', 'closed') or r.event_date < %(today)s or c.status = 'cancelled') and coalesce(c.status, '') not in ('draft', 'artist_signed', 'signed')",
    }[box]
    cur = await conn.execute(
        f"""select r.id, r.organisation, r.event_type, r.event_date, r.start_time, r.audience_size,
                   r.budget, r.location_text, r.status, rr.status as my_status,
                   af.name->>'en' as art_form_name, af.icon as art_form_icon,
                   c.id as contract_id, c.status as contract_status, c.fee,
                   (select coalesce(sum(p.amount), 0) from public.payments p where p.contract_id = c.id
                      and p.status in ('created', 'pending'))::int as amount_due
            from public.request_recipients rr
            join public.requests r on r.id = rr.request_id
            left join public.art_forms af on af.slug = r.art_form
            left join lateral (select * from public.contracts c where c.request_id = r.id
                               and c.artist_id = rr.artist_id order by c.created_at desc limit 1) c on true
            where rr.artist_id = %(a)s and ({where})
            order by r.event_date""",
        {"a": artist["artist_id"], "today": datetime.now(IST).date()},
    )
    return _j(await cur.fetchall())


@router.get("/artist/requests/{request_id}")
async def artist_request(
    request_id: UUID, artist: Artist, conn: Conn, lang: str | None = None
) -> dict[str, Any]:
    await _artist_request(conn, artist, request_id)
    await conn.execute(
        "update public.request_recipients set status = 'seen' where request_id = %s and artist_id = %s and status = 'new'",
        (request_id, artist["artist_id"]),
    )
    return await request_view(conn, request_id, artist_id=artist["artist_id"], lang=lang)


class QuoteIn(BaseModel):
    amount: int | None = Field(default=None, gt=0, le=10_000_000)
    advance_percent: int = Field(default=30, ge=0, le=100)
    message: str | None = Field(default=None, max_length=300)


@router.post("/artist/requests/{request_id}/accept")
async def accept_route(
    request_id: UUID, body: QuoteIn, artist: Artist, conn: Conn
) -> dict[str, Any]:
    """Tap path: the app already showed the summary card and got a Yes."""
    async with conn.transaction():
        await artist_quote(
            conn, artist, request_id, amount=None, advance_percent=body.advance_percent, via="tap"
        )
    return await request_view(conn, request_id, artist_id=artist["artist_id"])


@router.post("/artist/requests/{request_id}/counter")
async def counter_route(
    request_id: UUID, body: QuoteIn, artist: Artist, conn: Conn
) -> dict[str, Any]:
    if body.amount is None:
        raise AppError(400, "amount_needed", "Say how much you would charge.")
    async with conn.transaction():
        await artist_quote(conn, artist, request_id, amount=body.amount,
                           advance_percent=body.advance_percent, message=body.message, via="tap")  # fmt: skip
    return await request_view(conn, request_id, artist_id=artist["artist_id"])


@router.post("/artist/requests/{request_id}/decline")
async def decline_route(request_id: UUID, artist: Artist, conn: Conn) -> dict[str, Any]:
    await artist_decline(conn, artist, request_id)
    return await request_view(conn, request_id, artist_id=artist["artist_id"])


class SignIn(BaseModel):
    otp: str = Field(min_length=4, max_length=8)


@router.post("/artist/contracts/{contract_id}/otp")
async def contract_otp(contract_id: UUID, artist: Artist, conn: Conn) -> dict[str, Any]:
    """Send the one-time code for signing (TEST MODE: shown on screen)."""
    c = await _contract(conn, contract_id)
    if str(c["artist_id"]) != str(artist["artist_id"]):
        raise not_found("contract")
    return await otp.issue(conn, artist["phone"])


@router.post("/artist/contracts/{contract_id}/sign")
async def artist_sign_route(
    contract_id: UUID, body: SignIn, artist: Artist, conn: Conn
) -> dict[str, Any]:
    """Tap path: Yes on the contract card + the code."""
    await otp.check(conn, artist["phone"], body.otp)
    async with conn.transaction():
        out = await artist_sign(conn, artist, contract_id, via="tap")
        # The matching approval is now done too.
        await conn.execute(
            """update public.pending_actions set status = 'executed', decided_at = now(),
                 decided_by = %s, result = %s
               where tool = 'confirm_contract' and status = 'waiting' and args->>'contract_id' = %s""",
            (artist["id"], Jsonb(_j(out)), str(contract_id)),
        )
        await conn.execute(
            "insert into public.audit_log (actor_id, action, data) values (%s, 'approval.decide', %s)",
            (
                artist["id"],
                Jsonb(
                    {"contract_id": str(contract_id), "approve": True, "via": "tap", "otp": True}
                ),
            ),
        )
    c = await _contract(conn, contract_id)
    return await request_view(conn, c["request_id"], artist_id=artist["artist_id"])


async def send_payment_reminder(
    conn: Conn, artist: dict[str, Any], contract_id: Any
) -> dict[str, Any]:
    """Low-risk: follows contract terms the artist already approved. At most once a day."""
    c = await _contract(conn, contract_id)
    if str(c["artist_id"]) != str(artist["artist_id"]):
        raise not_found("contract")
    cur = await conn.execute(
        """select * from public.payments where contract_id = %s and status in ('created', 'pending')
           order by case type when 'advance' then 0 else 1 end limit 1""",
        (contract_id,),
    )
    p = await cur.fetchone()
    if not p:
        return {"sent": False, "reason": "nothing_due"}
    cur = await conn.execute(
        "select 1 from public.payment_reminders where payment_id = %s and sent_at > now() - interval '20 hours'",
        (p["id"],),
    )
    if await cur.fetchone():
        return {"sent": False, "reason": "already_reminded_today"}
    days = (datetime.now(IST).date() - c["event_date"]).days
    msg = f"Reminder from {c['terms']['troupe']}: {rupees(p['amount'])} ({p['type']}) is due, as agreed in the contract."
    await conn.execute(
        """insert into public.payment_reminders (payment_id, contract_id, day_after_event, channel, message)
           values (%s, %s, %s, 'in_app', %s)""",
        (p["id"], contract_id, max(0, days), msg),
    )
    await notify(conn, c["organiser_id"], kind="payment", title="Payment due", body=msg,
                 data={"url": f"/my-requests/{c['request_id']}"}, dedupe_key=f"manual-remind:{p['id']}:{datetime.now(IST).date()}")  # fmt: skip
    await _audit(conn, artist["id"], "payment.remind", {"payment_id": p["id"]})
    return {"sent": True, "amount": p["amount"], "type": p["type"]}


@router.post("/artist/contracts/{contract_id}/remind")
async def remind_route(contract_id: UUID, artist: Artist, conn: Conn) -> dict[str, Any]:
    return _j(await send_payment_reminder(conn, artist, contract_id))


async def artist_cancel_contract(
    conn: Conn, artist: dict[str, Any], contract_id: Any, via: str
) -> dict[str, Any]:
    """Recovery: refund the advance (TEST MODE) and offer the organiser substitute troupes."""
    c = await _contract(conn, contract_id, lock=True)
    if str(c["artist_id"]) != str(artist["artist_id"]):
        raise not_found("contract")
    if c["status"] in ("cancelled", "completed"):
        raise AppError(409, "contract_closed", "This contract can no longer be cancelled.")
    await conn.execute(
        "update public.contracts set status = 'cancelled' where id = %s", (contract_id,)
    )
    await conn.execute(
        """update public.payments set status = case when status = 'paid' then 'refunded' else 'failed' end,
             metadata = metadata || '{"reason":"artist_cancelled"}'::jsonb
           where contract_id = %s and status in ('created', 'pending', 'paid')""",
        (contract_id,),
    )
    cur = await conn.execute("select * from public.requests where id = %s", (c["request_id"],))
    r = await cur.fetchone()
    cur = await conn.execute(
        "select extensions.st_y(location::extensions.geometry) as lat, extensions.st_x(location::extensions.geometry) as lng from public.requests where id = %s",
        (r["id"],),
    )
    loc = await cur.fetchone()
    subs = await match_artists(conn, art_form=r["art_form"] or (await _artist_forms(conn, artist))[0],
                               lat=loc["lat"], lng=loc["lng"], exclude=[artist["artist_id"], r["organiser_id"]], limit=SUBSTITUTES)  # fmt: skip
    details = {**(r["details"] or {}), "substitutes": [
        {"artist_id": str(s["id"]), "troupe_name": s["troupe_name"], "km": round(s["km"], 1) if s["km"] is not None else None}
        for s in subs]}  # fmt: skip
    await conn.execute(
        "update public.requests set status = 'open', details = %s where id = %s",
        (Jsonb(details), r["id"]),
    )
    await conn.execute(
        "update public.request_recipients set status = 'declined' where request_id = %s and artist_id = %s",
        (r["id"], artist["artist_id"]),
    )
    await _audit(
        conn, artist["id"], "contract.artist_cancel", {"contract_id": contract_id, "via": via}
    )
    names = ", ".join(s["troupe_name"] for s in subs[:3])
    await notify(
        conn,
        r["organiser_id"],
        kind="cancel",
        title="The artists had to cancel",
        body=f"{c['terms']['troupe']} cancelled. Any advance is refunded (test mode)."
        + (f" Similar troupes who can come: {names}. Tap to invite one." if subs else ""),
        data={"url": f"/my-requests/{r['id']}", "request_id": str(r["id"])},
        dedupe_key=f"artist-cancel:{contract_id}",
    )
    return {"cancelled": True, "substitutes": len(subs)}


@router.post("/artist/contracts/{contract_id}/cancel")
async def artist_cancel_route(contract_id: UUID, artist: Artist, conn: Conn) -> dict[str, Any]:
    async with conn.transaction():
        await artist_cancel_contract(conn, artist, contract_id, via="tap")
    c = await _contract(conn, contract_id)
    return await request_view(conn, c["request_id"], artist_id=artist["artist_id"])
