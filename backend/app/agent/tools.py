"""The agent's tools (CLAUDE.md §6.3).

kind:
  read      no side effects
  draft     creates/edits drafts only (free; nothing customer-visible)
  approval  never acts: proposes a pending action that needs the artist's yes
  logged    low-risk write, recorded in the audit log
"""

import difflib
import logging
import re
from collections.abc import Awaitable, Callable
from dataclasses import dataclass, field
from datetime import UTC, date, datetime, timedelta
from typing import Any, Literal
from uuid import UUID

from psycopg.types.json import Jsonb

from app.agent import actions
from app.agent.executors import own_show
from app.agent.fmt import IST, rupees, when
from app.agent.llm import Provider, ToolSpec
from app.agent.memory import get_memory, set_memory
from app.api import artist as artist_api
from app.api import shows as shows_api
from app.api.shows_sql import localise, shape_show, show_select
from app.core.errors import AppError
from app.core.security import Conn
from app.services.languages import LANGUAGE_CODES
from app.voice.translate import translate

log = logging.getLogger(__name__)
Kind = Literal["read", "draft", "approval", "logged"]


@dataclass
class Ctx:
    conn: Conn
    artist: dict[str, Any]  # profile row + artist_id
    lang: str
    session_id: UUID | None
    provider: Provider
    cards: list[dict[str, Any]] = field(default_factory=list)
    # Approvals proposed during this turn: the artist must hear them before answering.
    proposed: set[str] = field(default_factory=set)


Handler = Callable[[Ctx, dict[str, Any]], Awaitable[dict[str, Any]]]


@dataclass(frozen=True)
class Tool:
    spec: ToolSpec
    kind: Kind
    handler: Handler


REGISTRY: dict[str, Tool] = {}


def tool(name: str, kind: Kind, description: str, params: dict[str, Any] | None = None):
    schema = {"type": "object", "properties": params or {}, "required": []}

    def wrap(fn: Handler) -> Handler:
        REGISTRY[name] = Tool(ToolSpec(name, description, schema), kind, fn)
        return fn

    return wrap


def required(name: str, *fields: str) -> None:
    REGISTRY[name].spec.parameters["required"] = list(fields)


# --- helpers ----------------------------------------------------------------------

S = {"type": "string"}
I = {"type": "integer"}  # noqa: E741


async def show_card(ctx: Ctx, show_id: UUID | str) -> dict[str, Any]:
    cur = await ctx.conn.execute(
        f"{show_select(False)} where s.id = %(id)s", {"id": UUID(str(show_id))}
    )
    s = shape_show(await cur.fetchone(), ctx.lang, owner=True)
    ctx.cards.append({"type": "show", "show": s})
    return s


def show_brief(s: dict[str, Any]) -> dict[str, Any]:
    return {
        "id": str(s["id"]),
        "title": s["title"],
        "when": when(s["starts_at"]),
        "status": s["status"],
        "venue": s.get("venue_name") or s.get("venue", {}).get("name"),
        "seats_sold": s.get("seats_sold"),
        "seats_total": s["seats_total"],
        "price": s["price"],
        "deal_price": s.get("deal_price") if s.get("deal_active") else None,
    }


def _norm(s: str) -> str:
    s = s.lower()
    s = re.sub(r"\b(the|hall|ground|grounds|theatre|theater|venue|kalari)\b", " ", s)
    return re.sub(r"[^a-z0-9ऀ-෿ ]+", " ", s).strip()


async def resolve_venue(ctx: Ctx, name: str | None) -> dict[str, Any] | None:
    cur = await ctx.conn.execute(
        """select v.id, v.name, v.area, v.capacity from public.venues v, public.artists a
           where a.id = %(a)s and (v.added_by = %(p)s or a.home_location is null
             or extensions.st_dwithin(v.location, a.home_location, 200000))""",
        {"a": ctx.artist["artist_id"], "p": ctx.artist["id"]},
    )
    venues = await cur.fetchall()
    if not name:
        usual = (await get_memory(ctx.conn, ctx.artist["artist_id"])).get("usual_venue") or {}
        return next((v for v in venues if str(v["id"]) == str(usual.get("venue_id"))), None)
    target = _norm(name)
    best, score = None, 0.0
    for v in venues:
        cand = _norm(v["name"])
        r = difflib.SequenceMatcher(None, target, cand).ratio()
        if target and (target in cand or cand in target):
            r = max(r, 0.9)
        if r > score:
            best, score = v, r
    return best if score >= 0.55 else None


def parse_when(d: str | None, t: str | None) -> datetime:
    try:
        day = date.fromisoformat(str(d))
        hh, mm = (int(x) for x in str(t).split(":")[:2])
        return datetime(day.year, day.month, day.day, hh, mm, tzinfo=IST)
    except (ValueError, TypeError) as e:
        raise AppError(400, "bad_datetime", "Need a date (YYYY-MM-DD) and time (HH:MM).") from e


async def resolve_art_form(ctx: Ctx, said: str | None) -> str | None:
    """A slug or a spoken/typed name (any language we store) → catalogue slug."""
    if not said:
        return None
    cur = await ctx.conn.execute(
        """select slug, name from public.art_forms
           where slug = %(s)s or lower(name->>'en') = lower(%(s)s)
              or exists (select 1 from jsonb_each_text(name) j where lower(j.value) = lower(%(s)s))
           limit 1""",
        {"s": said.strip()},
    )
    hit = await cur.fetchone()
    if hit:
        return hit["slug"]
    cur = await ctx.conn.execute("select slug, name->>'en' as en from public.art_forms")
    rows = await cur.fetchall()
    names = {r["en"].lower(): r["slug"] for r in rows if r["en"]}
    close = difflib.get_close_matches(said.strip().lower(), list(names), n=1, cutoff=0.8)
    return names[close[0]] if close else None


async def art_form_name(ctx: Ctx, slug: str) -> str:
    cur = await ctx.conn.execute("select name from public.art_forms where slug = %s", (slug,))
    row = await cur.fetchone()
    return localise(row["name"], "en") if row else slug


# --- read tools -------------------------------------------------------------------


@tool(
    "get_dashboard", "read", "Overview: next show, this week's earnings, drafts, waiting approvals."
)
async def get_dashboard(ctx: Ctx, a: dict[str, Any]) -> dict[str, Any]:
    d = await artist_api.dashboard(ctx.artist, ctx.conn, ctx.lang)
    nxt = d["next_show"]
    if nxt:
        ctx.cards.append({"type": "show", "show": nxt})
    return {
        "next_show": show_brief({**nxt, "venue_name": nxt["venue"]["name"]}) if nxt else None,
        "week": d["week"],
        "balance": d["balance"],
        "drafts": d["drafts"],
        "new_requests": d["new_requests"],
        "pending_approvals": d["pending_approvals"],
    }


@tool(
    "list_shows",
    "read",
    "The artist's shows. status: upcoming (default), draft, past, all.",
    {"status": {"type": "string", "enum": ["upcoming", "draft", "past", "all"]}},
)
async def list_shows(ctx: Ctx, a: dict[str, Any]) -> dict[str, Any]:
    status = a.get("status") or "upcoming"
    where = {
        "upcoming": "s.status = 'published' and s.starts_at > now()",
        "draft": "s.status = 'draft'",
        "past": "s.starts_at <= now() and s.status <> 'draft'",
        "all": "true",
    }[status]
    order = "s.starts_at" if status in ("upcoming", "draft") else "s.starts_at desc"
    cur = await ctx.conn.execute(
        f"""{show_select(False)} where s.artist_id = %(a)s and {where} order by {order} limit 10""",
        {"a": ctx.artist["artist_id"]},
    )
    rows = await cur.fetchall()
    return {"shows": [show_brief({**r, "venue_name": r["v_name"]}) for r in rows]}


@tool(
    "get_show_stats",
    "read",
    "Seats sold, money and check-ins for one show (default: the next show).",
    {"show_id": S},
)
async def get_show_stats(ctx: Ctx, a: dict[str, Any]) -> dict[str, Any]:
    sid = a.get("show_id")
    if not sid:
        cur = await ctx.conn.execute(
            """select id from public.shows where artist_id = %s and status = 'published'
               and starts_at + make_interval(mins => duration_min) > now()
               order by starts_at limit 1""",
            (ctx.artist["artist_id"],),
        )
        row = await cur.fetchone()
        if not row:
            return {"error": "no_upcoming_show"}
        sid = row["id"]
    await own_show(ctx.conn, ctx.artist, str(sid))
    s = await show_card(ctx, sid)
    return {
        **show_brief({**s, "venue_name": s["venue"]["name"]}),
        "seats_left": s["seats_left"],
        "revenue": s["revenue"],
        "checked_in": s["checked_in"],
    }


@tool("list_bookings", "read", "Who booked a show.", {"show_id": S})
async def list_bookings(ctx: Ctx, a: dict[str, Any]) -> dict[str, Any]:
    await own_show(ctx.conn, ctx.artist, a.get("show_id", ""))
    cur = await ctx.conn.execute(
        """select p.name, b.qty, b.amount, t.checked_in_at is not null as checked_in
           from public.bookings b join public.profiles p on p.id = b.customer_id
           left join public.tickets t on t.booking_id = b.id
           where b.show_id = %s and b.status = 'confirmed' order by b.created_at desc limit 30""",
        (a["show_id"],),
    )
    rows = await cur.fetchall()
    return {"bookings": rows, "count": len(rows), "seats": sum(r["qty"] for r in rows)}


@tool(
    "list_requests",
    "read",
    "Private booking requests (schools, companies, hotels) and active contracts with what is due.",
)
async def list_requests(ctx: Ctx, a: dict[str, Any]) -> dict[str, Any]:
    from app.api.private import artist_inbox

    new = await artist_inbox(ctx.artist, ctx.conn, "new")
    active = await artist_inbox(ctx.artist, ctx.conn, "active")
    for r in new[:3]:
        ctx.cards.append({"type": "request", "request": r})
    return {"new_requests": new, "contracts": active}


async def _my_request(ctx: Ctx, request_id: str) -> dict[str, Any]:
    from app.api.private import request_view

    try:
        UUID(str(request_id))
    except ValueError as e:
        raise AppError(404, "not_found", "Which request? Use list_requests for ids.") from e
    cur = await ctx.conn.execute(
        "select 1 from public.request_recipients where request_id = %s and artist_id = %s",
        (request_id, ctx.artist["artist_id"]),
    )
    if not await cur.fetchone():
        raise AppError(404, "not_found", "No such request in your inbox.")
    return await request_view(ctx.conn, request_id, artist_id=ctx.artist["artist_id"])


def _req_rows(r: dict[str, Any]) -> list[dict[str, str]]:
    return [
        {"key": "contract.organiser", "value": r.get("organisation") or r["event_type"]},
        {"key": "detail.when", "value": str(r["event_date"])},
        {"key": "request.audience", "value": str(r.get("audience_size") or "—")},
    ]


@tool(
    "accept_request",
    "approval",
    "Accept a private booking request at the organiser's budget. Needs the artist's yes; then a contract is drafted for them to sign.",
    {"request_id": S, "advance_percent": I},
)
async def accept_request(ctx: Ctx, a: dict[str, Any]) -> dict[str, Any]:
    r = await _my_request(ctx, a.get("request_id", ""))
    if r["status"] not in ("open", "quoted"):
        return {"error": "request_closed"}
    pct = int(a.get("advance_percent") or 30)
    p = await actions.propose(
        ctx.conn,
        artist=ctx.artist,
        session_id=ctx.session_id,
        tool="accept_request",
        args={"request_id": r["id"], "advance_percent": pct},
        summary=(
            f"Accept {r.get('organisation') or 'the organiser'}'s request: {r.get('art_form_name') or 'a performance'} "
            f"on {r['event_date']} for {r.get('audience_size') or 'their'} people, for {rupees(r['budget'] or 0)} "
            f"with {pct}% advance. A contract will be drafted for you to sign."
        ),
        rows=[*_req_rows(r), {"key": "contract.fee", "value": rupees(r["budget"] or 0)}],
        amount=r["budget"],
        lang=ctx.lang,
        supersede_key=f"request:{r['id']}",
    )
    ctx.cards.append({"type": "approval", "action": p})
    return {"waiting_for_approval": True, "pending_action_id": str(p["id"])}


@tool(
    "send_counter_offer",
    "approval",
    "Offer the organiser a different fee (and advance %). Needs the artist's yes.",
    {"request_id": S, "amount": I, "advance_percent": I, "message": S},
)
async def send_counter_offer(ctx: Ctx, a: dict[str, Any]) -> dict[str, Any]:
    r = await _my_request(ctx, a.get("request_id", ""))
    amount = int(a.get("amount") or 0)
    if amount <= 0:
        return {"error": "amount_needed", "hint": "Ask how much they want to charge."}
    pct = int(a.get("advance_percent") or 30)
    p = await actions.propose(
        ctx.conn,
        artist=ctx.artist,
        session_id=ctx.session_id,
        tool="send_counter_offer",
        args={
            "request_id": r["id"],
            "amount": amount,
            "advance_percent": pct,
            "message": a.get("message"),
        },
        summary=(
            f"Send {r.get('organisation') or 'the organiser'} a quote of {rupees(amount)} "
            f"(their budget {rupees(r['budget'] or 0)}), {pct}% advance."
        ),
        rows=[*_req_rows(r), {"key": "contract.fee", "value": rupees(amount)}],
        amount=amount,
        lang=ctx.lang,
        supersede_key=f"request:{r['id']}",
    )
    ctx.cards.append({"type": "approval", "action": p})
    return {"waiting_for_approval": True, "pending_action_id": str(p["id"])}


@tool(
    "decline_request",
    "approval",
    "Politely decline a private booking request. Needs the artist's yes.",
    {"request_id": S},
)
async def decline_request(ctx: Ctx, a: dict[str, Any]) -> dict[str, Any]:
    r = await _my_request(ctx, a.get("request_id", ""))
    p = await actions.propose(
        ctx.conn,
        artist=ctx.artist,
        session_id=ctx.session_id,
        tool="decline_request",
        args={"request_id": r["id"]},
        summary=f"Decline {r.get('organisation') or 'the organiser'}'s request for {r['event_date']}.",
        rows=_req_rows(r),
        lang=ctx.lang,
        supersede_key=f"request:{r['id']}",
    )
    ctx.cards.append({"type": "approval", "action": p})
    return {"waiting_for_approval": True, "pending_action_id": str(p["id"])}


@tool(
    "create_contract",
    "approval",
    "Draft the contract for a request whose quote was accepted (if it doesn't exist yet).",
    {"request_id": S},
)
async def create_contract(ctx: Ctx, a: dict[str, Any]) -> dict[str, Any]:
    r = await _my_request(ctx, a.get("request_id", ""))
    if r.get("contract"):
        return {
            "exists": True,
            "contract_id": r["contract"]["id"],
            "status": r["contract"]["status"],
        }
    if not any(q["status"] == "accepted" for q in r["quotes"]):
        return {"error": "no_accepted_quote", "hint": "The organiser has not accepted a quote yet."}
    p = await actions.propose(
        ctx.conn, artist=ctx.artist, session_id=ctx.session_id, tool="create_contract",
        args={"request_id": r["id"]}, summary=f"Draft the contract with {r.get('organisation') or 'the organiser'}.",
        rows=_req_rows(r), lang=ctx.lang, supersede_key=f"mkcontract:{r['id']}",
    )  # fmt: skip
    ctx.cards.append({"type": "approval", "action": p})
    return {"waiting_for_approval": True, "pending_action_id": str(p["id"])}


@tool(
    "confirm_contract",
    "approval",
    "Sign a drafted contract. Reads it out; needs the artist's yes AND a one-time code typed on screen.",
    {"contract_id": S},
)
async def confirm_contract(ctx: Ctx, a: dict[str, Any]) -> dict[str, Any]:
    from app.services import contracts as cdoc

    cur = await ctx.conn.execute(
        "select * from public.contracts where id::text = %s and artist_id = %s",
        (str(a.get("contract_id", "")), ctx.artist["artist_id"]),
    )
    c = await cur.fetchone()
    if not c:
        return {"error": "not_found"}
    if c["status"] != "draft":
        return {"already": c["status"]}
    t = c["terms"]
    p = await actions.propose(
        ctx.conn,
        artist=ctx.artist,
        session_id=ctx.session_id,
        tool="confirm_contract",
        args={"contract_id": str(c["id"]), "request_id": str(c["request_id"])},
        summary=cdoc.plain_summary(t),
        rows=[
            {"key": "contract.organiser", "value": t["organiser"]},
            {"key": "contract.fee", "value": rupees(t["fee"])},
            {
                "key": "contract.advance",
                "value": f"{rupees(t['advance'])} ({t['advance_percent']}%)",
            },
        ],
        amount=t["fee"],
        requires_otp=True,
        lang=ctx.lang,
        supersede_key=f"contract:{c['id']}",
    )
    ctx.cards.append({"type": "approval", "action": p})
    return {"waiting_for_approval": True, "needs_code": True, "summary": p["summary_en"]}


@tool(
    "cancel_contract",
    "approval",
    "Cancel a private booking the artist can no longer do. Refunds the advance and offers the organiser substitute troupes. Needs the artist's yes.",
    {"contract_id": S},
)
async def cancel_contract(ctx: Ctx, a: dict[str, Any]) -> dict[str, Any]:
    cur = await ctx.conn.execute(
        "select * from public.contracts where id::text = %s and artist_id = %s and status not in ('cancelled', 'completed')",
        (str(a.get("contract_id", "")), ctx.artist["artist_id"]),
    )
    c = await cur.fetchone()
    if not c:
        return {"error": "not_found"}
    p = await actions.propose(
        ctx.conn, artist=ctx.artist, session_id=ctx.session_id, tool="cancel_contract",
        args={"contract_id": str(c["id"])},
        summary=f"Cancel the booking with {c['terms']['organiser']} on {c['event_date']}. Any advance is refunded and they are offered other troupes.",
        rows=[{"key": "contract.organiser", "value": c["terms"]["organiser"]}, {"key": "contract.fee", "value": rupees(c["fee"])}],
        lang=ctx.lang, supersede_key=f"cancelcontract:{c['id']}",
    )  # fmt: skip
    ctx.cards.append({"type": "approval", "action": p})
    return {"waiting_for_approval": True, "pending_action_id": str(p["id"])}


@tool(
    "send_payment_reminder",
    "logged",
    "Remind the organiser about money due under a signed contract (at most once a day).",
    {"contract_id": S},
)
async def send_payment_reminder(ctx: Ctx, a: dict[str, Any]) -> dict[str, Any]:
    from app.api.private import send_payment_reminder as remind

    return await remind(ctx.conn, ctx.artist, a.get("contract_id", ""))


@tool(
    "get_earnings",
    "read",
    "Earnings for week, month or all time, and the balance ready to pay out.",
    {"period": {"type": "string", "enum": ["week", "month", "all"]}},
)
async def get_earnings(ctx: Ctx, a: dict[str, Any]) -> dict[str, Any]:
    e = await artist_api.earnings(ctx.artist, ctx.conn, a.get("period") or "week")
    ctx.cards.append(
        {"type": "earnings", "period": e["period"], "totals": e["totals"], "balance": e["balance"]}
    )
    return {
        "period": e["period"],
        "totals": e["totals"],
        "balance": e["balance"],
        "shows": len(e["shows"]),
    }


@tool("list_venues", "read", "Nearby venues (optionally matching a name).", {"query": S})
async def list_venues(ctx: Ctx, a: dict[str, Any]) -> dict[str, Any]:
    q = a.get("query")
    cur = await ctx.conn.execute(
        """select v.name, v.area, v.capacity, v.type,
                  round((extensions.st_distance(v.location, ar.home_location) / 1000)::numeric, 1) as km
           from public.venues v, public.artists ar where ar.id = %(a)s
             and (%(q)s::text is null or v.name ilike '%%' || %(q)s || '%%')
           order by km nulls last limit 8""",
        {"a": ctx.artist["artist_id"], "q": q},
    )
    return {"venues": await cur.fetchall()}


@tool(
    "get_calendar",
    "read",
    "Shows and free/busy marks between two dates (YYYY-MM-DD).",
    {"from_date": S, "to_date": S},
)
async def get_calendar(ctx: Ctx, a: dict[str, Any]) -> dict[str, Any]:
    start = date.fromisoformat(a.get("from_date") or datetime.now(IST).date().isoformat())
    end = date.fromisoformat(a.get("to_date") or (start + timedelta(days=14)).isoformat())
    cur = await ctx.conn.execute(
        """select id, title, starts_at, status from public.shows
           where artist_id = %s and status in ('published', 'draft')
             and (starts_at at time zone 'Asia/Kolkata')::date between %s and %s order by starts_at""",
        (ctx.artist["artist_id"], start, end),
    )
    shows = [
        {"title": r["title"], "when": when(r["starts_at"]), "status": r["status"]}
        for r in await cur.fetchall()
    ]
    cur = await ctx.conn.execute(
        "select date, part, status, note from public.availability "
        "where artist_id = %s and date between %s and %s order by date",
        (ctx.artist["artist_id"], start, end),
    )
    return {"shows": shows, "availability": await cur.fetchall()}


@tool(
    "suggest_price",
    "read",
    "Fair ticket price: costs (troupe, travel, rehearsal, costumes) vs similar shows nearby.",
    {"venue_name": S, "seats": I, "art_form": S},
)
async def suggest_price(ctx: Ctx, a: dict[str, Any]) -> dict[str, Any]:
    v = await resolve_venue(ctx, a.get("venue_name"))
    if not v:
        return {"error": "venue_unknown", "hint": "Ask which venue."}
    art = (
        a.get("art_form")
        or (await artist_api._artist_out(ctx.conn, ctx.artist["artist_id"]))["art_forms"][0]["slug"]
    )
    s = await artist_api.pricing_suggest(
        ctx.artist, ctx.conn, art, v["id"], int(a.get("seats") or v["capacity"] or 50)
    )
    ctx.cards.append({"type": "price", "suggestion": s, "venue": v["name"]})
    return {
        "suggested": s["suggested_price"],
        "break_even": s["break_even_price"],
        "similar_range": [s["similar_min"], s["similar_max"]],
        "total_cost": s["total_cost"],
    }


@tool(
    "draft_show_description",
    "read",
    "Write a short, warm show description from the artist's notes (returns English + their language).",
    {"notes": S, "title": S},
)
async def draft_show_description(ctx: Ctx, a: dict[str, Any]) -> dict[str, Any]:
    reply = await ctx.provider.complete(
        "Write 2 short, warm, factual sentences in English describing a folk performance for "
        "visitors. Use only the facts given; never invent history. Plain text only.",
        ctx.provider.user_message(f"Title: {a.get('title', '')}\nNotes: {a.get('notes', '')}"),
        [],
        max_tokens=300,
    )
    en = (reply.text or "").strip()
    local = await translate(en, ctx.lang) if ctx.lang != "en" and en else en
    return {"english": en, "translated": local}


@tool(
    "translate_text",
    "read",
    "Translate text into one of the app languages (code: en, hi, bn, mr, ta, te, kn, ml, gu, pa, or).",
    {"text": S, "target_language": S},
)
async def translate_text(ctx: Ctx, a: dict[str, Any]) -> dict[str, Any]:
    target = a.get("target_language") or ctx.lang
    if target not in LANGUAGE_CODES:
        return {"error": "unsupported_language"}
    return {"translated": await translate(a.get("text", ""), target)}


# --- drafts (free) -----------------------------------------------------------------


@tool(
    "create_show",
    "draft",
    "Create a DRAFT show (nothing is public yet), then ask the artist to approve publishing. "
    "Missing fields fall back to the artist's usual show (memory). date: YYYY-MM-DD, time: HH:MM 24h.",
    {
        "date": S,
        "time": S,
        "venue_name": S,
        "seats": I,
        "price": I,
        "duration_min": I,
        "title": S,
        "art_form": S,
        "description": S,
    },
)
async def create_show(ctx: Ctx, a: dict[str, Any]) -> dict[str, Any]:
    mem = await get_memory(ctx.conn, ctx.artist["artist_id"])
    usual = mem.get("usual_show") or {}
    profile = await artist_api._artist_out(ctx.conn, ctx.artist["artist_id"])
    # Any art form in the catalogue (by slug or name); else the artist's main one.
    art = await resolve_art_form(ctx, a.get("art_form")) or profile["art_forms"][0]["slug"]
    starts = parse_when(a.get("date"), a.get("time") or usual.get("start"))
    if starts < datetime.now(UTC) + timedelta(minutes=30):
        return {"error": "time_in_past", "hint": "Ask for a future date and time."}
    venue = await resolve_venue(ctx, a.get("venue_name"))
    if not venue:
        return {"error": "venue_unknown", "hint": "Ask which venue (or call list_venues)."}
    seats = int(a.get("seats") or usual.get("seats") or venue["capacity"] or 50)
    price = a.get("price") if a.get("price") is not None else usual.get("price")
    if price is None:
        return {"error": "price_missing", "hint": "Ask the ticket price (or call suggest_price)."}
    body = shows_api.ShowIn(
        venue_id=venue["id"],
        art_form=art,
        title=(a.get("title") or await art_form_name(ctx, art))[:120],
        description=a.get("description"),
        starts_at=starts,
        duration_min=int(a.get("duration_min") or usual.get("duration_min") or 60),
        seats_total=seats,
        price=int(price),
    )
    s = await shows_api.create_show(body, ctx.artist, ctx.conn)
    await ctx.conn.execute(
        "insert into public.audit_log (actor_id, action, data) values (%s, 'agent.create_draft', %s)",
        (ctx.artist["id"], Jsonb({"show_id": str(s["id"])})),
    )
    ctx.cards.append({"type": "show", "show": s})
    pending = await _propose_publish(ctx, s)
    return {
        "draft_created": show_brief({**s, "venue_name": venue["name"]}),
        "pending_action": {"id": str(pending["id"]), "summary": pending["summary_en"]},
        "next": "Read the summary back briefly and ask for a yes to publish.",
    }


async def _propose_publish(ctx: Ctx, s: dict[str, Any]) -> dict[str, Any]:
    venue = s.get("venue", {}).get("name") or s.get("venue_name")
    summary = f"Publish “{s['title']}” on {when(s['starts_at'])} at {venue}: {s['seats_total']} seats at {rupees(s['price'])}."
    p = await actions.propose(
        ctx.conn,
        artist=ctx.artist,
        session_id=ctx.session_id,
        tool="publish_show",
        args={"show_id": str(s["id"])},
        summary=summary,
        rows=[
            {"key": "detail.when", "value": when(s["starts_at"])},
            {"key": "detail.venue", "value": venue},
            {"key": "booking.seats", "value": str(s["seats_total"])},
            {"key": "host.ticketPrice", "value": rupees(s["price"])},
        ],
        lang=ctx.lang,
        supersede_key=f"publish:{s['id']}",
    )
    ctx.cards.append({"type": "approval", "action": p})
    return p


# --- approval tools (propose only) ------------------------------------------------------


@tool(
    "publish_show", "approval", "Ask the artist to approve publishing a draft show.", {"show_id": S}
)
async def publish_show(ctx: Ctx, a: dict[str, Any]) -> dict[str, Any]:
    s = await own_show(ctx.conn, ctx.artist, a.get("show_id", ""))
    if s["status"] == "published":
        return {
            "already_published": True,
            "note": "This show is already live for customers. Tell the artist it is published.",
        }
    if s["status"] != "draft":
        return {"error": f"show_is_{s['status']}"}
    p = await _propose_publish(ctx, {**s, "venue": {"name": s["venue_name"]}})
    return {
        "waiting_for_approval": True,
        "pending_action_id": str(p["id"]),
        "summary": p["summary_en"],
    }


@tool(
    "update_show",
    "approval",
    "Change a show (date, time, seats, price, title, duration, description). Drafts change at once; "
    "published shows need the artist's yes.",
    {
        "show_id": S,
        "date": S,
        "time": S,
        "seats": I,
        "price": I,
        "title": S,
        "duration_min": I,
        "description": S,
    },
)
async def update_show(ctx: Ctx, a: dict[str, Any]) -> dict[str, Any]:
    s = await own_show(ctx.conn, ctx.artist, a.get("show_id", ""))
    changes: dict[str, Any] = {}
    if a.get("date") or a.get("time"):
        cur = s["starts_at"].astimezone(IST)
        changes["starts_at"] = parse_when(
            a.get("date") or cur.date().isoformat(), a.get("time") or f"{cur:%H:%M}"
        ).isoformat()
    for src, dst in [
        ("seats", "seats_total"),
        ("price", "price"),
        ("title", "title"),
        ("duration_min", "duration_min"),
        ("description", "description"),
    ]:
        if a.get(src) is not None:
            changes[dst] = a[src]
    if not changes:
        return {"error": "nothing_to_change"}
    if s["status"] == "draft":
        await shows_api.update_show(s["id"], shows_api.ShowPatch(**changes), ctx.artist, ctx.conn)
        await show_card(ctx, s["id"])
        return {"draft_updated": True, "changes": changes}
    desc = ", ".join(f"{k.replace('_', ' ')} → {v}" for k, v in changes.items())
    p = await actions.propose(
        ctx.conn,
        artist=ctx.artist,
        session_id=ctx.session_id,
        tool="update_show",
        args={"show_id": str(s["id"]), "changes": changes},
        summary=f"Change “{s['title']}” ({when(s['starts_at'])}): {desc}.",
        rows=[{"key": "manage.edit", "value": desc}],
        lang=ctx.lang,
        supersede_key=f"update:{s['id']}",
    )
    ctx.cards.append({"type": "approval", "action": p})
    return {"waiting_for_approval": True, "pending_action_id": str(p["id"])}


@tool(
    "cancel_show",
    "approval",
    "Ask the artist to approve cancelling a show (everyone is refunded).",
    {"show_id": S},
)
async def cancel_show(ctx: Ctx, a: dict[str, Any]) -> dict[str, Any]:
    s = await own_show(ctx.conn, ctx.artist, a.get("show_id", ""))
    cur = await ctx.conn.execute(
        "select count(*)::int as n, coalesce(sum(amount), 0)::int as total from public.bookings "
        "where show_id = %s and status = 'confirmed'",
        (s["id"],),
    )
    b = await cur.fetchone()
    p = await actions.propose(
        ctx.conn,
        artist=ctx.artist,
        session_id=ctx.session_id,
        tool="cancel_show",
        args={"show_id": str(s["id"])},
        summary=f"Cancel “{s['title']}” on {when(s['starts_at'])}. {b['n']} bookings will be refunded {rupees(b['total'])} in full.",
        rows=[
            {"key": "detail.when", "value": when(s["starts_at"])},
            {"key": "manage.bookings", "value": str(b["n"])},
        ],
        amount=b["total"],
        lang=ctx.lang,
        supersede_key=f"cancel:{s['id']}",
    )
    ctx.cards.append({"type": "approval", "action": p})
    return {"waiting_for_approval": True, "pending_action_id": str(p["id"]), "refunds": b}


@tool(
    "offer_discount",
    "approval",
    "Ask the artist to approve a last-minute deal price for unsold seats.",
    {"show_id": S, "deal_price": I},
)
async def offer_discount(ctx: Ctx, a: dict[str, Any]) -> dict[str, Any]:
    s = await own_show(ctx.conn, ctx.artist, a.get("show_id", ""))
    deal = int(a.get("deal_price") or 0)
    if s["status"] != "published" or not 0 < deal < s["price"]:
        return {"error": "deal_not_possible", "hint": "Deal must be below the ticket price."}
    left = s["seats_total"] - s["seats_taken"]
    p = await actions.propose(
        ctx.conn,
        artist=ctx.artist,
        session_id=ctx.session_id,
        tool="offer_discount",
        args={"show_id": str(s["id"]), "deal_price": deal},
        summary=f"Offer the {left} unsold seats of “{s['title']}” ({when(s['starts_at'])}) at {rupees(deal)} instead of {rupees(s['price'])}.",
        rows=[
            {"key": "detail.when", "value": when(s["starts_at"])},
            {"key": "manage.seatsLeft", "value": str(left)},
            {"key": "host.ticketPrice", "value": f"{rupees(s['price'])} → {rupees(deal)}"},
        ],
        lang=ctx.lang,
        supersede_key=f"deal:{s['id']}",
    )
    ctx.cards.append({"type": "approval", "action": p})
    return {"waiting_for_approval": True, "pending_action_id": str(p["id"])}


@tool(
    "request_payout", "approval", "Ask the artist to approve paying out the balance to the troupe."
)
async def request_payout(ctx: Ctx, a: dict[str, Any]) -> dict[str, Any]:
    balance = await artist_api._balance(ctx.conn, ctx.artist["artist_id"])
    if balance <= 0:
        return {"error": "nothing_to_pay"}
    members = (await artist_api._artist_out(ctx.conn, ctx.artist["artist_id"]))["members"]
    rows = [
        {
            "key": "troupe.name",
            "value": f"{m['name']} · {rupees(balance * m['share_percent'] / 100)}",
        }
        for m in members
    ]
    p = await actions.propose(
        ctx.conn,
        artist=ctx.artist,
        session_id=ctx.session_id,
        tool="request_payout",
        args={},
        summary=f"Pay out {rupees(balance)} to your troupe (test mode).",
        rows=rows,
        amount=balance,
        lang=ctx.lang,
        supersede_key="payout",
    )
    ctx.cards.append({"type": "approval", "action": p})
    return {"waiting_for_approval": True, "pending_action_id": str(p["id"]), "amount": balance}


@tool(
    "set_troupe_split",
    "approval",
    "Ask the artist to approve how payouts are shared. Percentages must add up to 100.",
    {
        "members": {
            "type": "array",
            "items": {
                "type": "object",
                "properties": {"name": S, "share_percent": {"type": "number"}},
                "required": ["name", "share_percent"],
            },
        }
    },
)
async def set_troupe_split(ctx: Ctx, a: dict[str, Any]) -> dict[str, Any]:
    members = a.get("members") or []
    total = round(sum(float(m.get("share_percent", 0)) for m in members), 2)
    if not members or total != 100:
        return {"error": "shares_not_100", "total": total}
    desc = ", ".join(f"{m['name']} {m['share_percent']}%" for m in members)
    p = await actions.propose(
        ctx.conn,
        artist=ctx.artist,
        session_id=ctx.session_id,
        tool="set_troupe_split",
        args={"members": members},
        summary=f"Set the troupe split: {desc}.",
        rows=[
            {"key": "troupe.name", "value": f"{m['name']} · {m['share_percent']}%"} for m in members
        ],
        lang=ctx.lang,
        supersede_key="troupe",
    )
    ctx.cards.append({"type": "approval", "action": p})
    return {"waiting_for_approval": True, "pending_action_id": str(p["id"])}


@tool(
    "update_profile",
    "approval",
    "Ask the artist to approve profile changes (troupe name, usual fee, travel distance, languages, bio).",
    {
        "troupe_name": S,
        "usual_fee": I,
        "travel_radius_km": I,
        "languages": {"type": "array", "items": S},
        "bio": S,
    },
)
async def update_profile(ctx: Ctx, a: dict[str, Any]) -> dict[str, Any]:
    changes = {
        k: v
        for k, v in a.items()
        if v is not None
        and k in {"troupe_name", "usual_fee", "travel_radius_km", "languages", "bio"}
    }
    if not changes:
        return {"error": "nothing_to_change"}
    desc = ", ".join(f"{k.replace('_', ' ')} → {v}" for k, v in changes.items())
    p = await actions.propose(
        ctx.conn,
        artist=ctx.artist,
        session_id=ctx.session_id,
        tool="update_profile",
        args={"changes": changes},
        summary=f"Update your profile: {desc}.",
        rows=[{"key": "manage.edit", "value": desc}],
        lang=ctx.lang,
        supersede_key="profile",
    )
    ctx.cards.append({"type": "approval", "action": p})
    return {"waiting_for_approval": True, "pending_action_id": str(p["id"])}


@tool(
    "decide_pending_action",
    "approval",
    "Record the artist's spoken answer to a waiting approval (approve true = yes).",
    {"approve": {"type": "boolean"}, "pending_action_id": S},
)
async def decide_pending_action(ctx: Ctx, a: dict[str, Any]) -> dict[str, Any]:
    aid = a.get("pending_action_id")
    if not aid:
        w = await actions.latest_waiting(ctx.conn, ctx.artist["artist_id"])
        if not w:
            return {"error": "nothing_waiting"}
        aid = w["id"]
    if str(aid) in ctx.proposed:
        # §6.4: the yes must come AFTER the artist has seen/heard this exact summary.
        return {
            "error": "ask_first",
            "hint": "Read the approval summary to the artist and wait for their answer next turn.",
        }
    out = await actions.decide(
        ctx.conn,
        artist=ctx.artist,
        action_id=UUID(str(aid)),
        approve=bool(a.get("approve")),
        lang=ctx.lang,
        via="voice_llm",
    )
    ctx.cards.append({"type": "approval", "action": out})
    return {"status": out["status"], "result": out["result"]}


# --- logged low-risk writes ---------------------------------------------------------------


@tool(
    "set_availability",
    "logged",
    "Mark days free or busy. part: morning, afternoon, evening or all.",
    {
        "dates": {"type": "array", "items": S},
        "status": {"type": "string", "enum": ["free", "busy"]},
        "part": {"type": "string", "enum": ["morning", "afternoon", "evening", "all"]},
        "note": S,
    },
)
async def set_availability(ctx: Ctx, a: dict[str, Any]) -> dict[str, Any]:
    days = []
    for d in (a.get("dates") or [])[:31]:
        try:
            days.append(date.fromisoformat(d))
        except ValueError:
            continue
    if not days or a.get("status") not in ("free", "busy"):
        return {"error": "need_dates_and_status"}
    part = a.get("part") or "all"
    for d in days:
        await ctx.conn.execute(
            """insert into public.availability (artist_id, date, part, status, note)
               values (%s, %s, %s, %s, %s)
               on conflict (artist_id, date, part) do update set status = excluded.status,
                 note = excluded.note""",
            (ctx.artist["artist_id"], d, part, a["status"], a.get("note")),
        )
    await ctx.conn.execute(
        "insert into public.audit_log (actor_id, action, data) values (%s, 'agent.set_availability', %s)",
        (
            ctx.artist["id"],
            Jsonb({"dates": [d.isoformat() for d in days], "status": a["status"], "part": part}),
        ),
    )
    return {"saved": len(days), "status": a["status"], "part": part}


@tool(
    "remember",
    "logged",
    "Remember a lasting preference or fact about the artist (e.g. usual start time, preferred venue).",
    {"key": S, "value": S},
)
async def remember(ctx: Ctx, a: dict[str, Any]) -> dict[str, Any]:
    key = re.sub(r"[^a-z0-9_]+", "_", (a.get("key") or "").lower()).strip("_")[:40]
    if not key or not a.get("value"):
        return {"error": "need_key_and_value"}
    await set_memory(ctx.conn, ctx.artist["artist_id"], f"note_{key}", a["value"])
    return {"remembered": key}


for _name, _fields in {
    "list_bookings": ["show_id"],
    "create_show": ["date", "time"],
    "publish_show": ["show_id"],
    "update_show": ["show_id"],
    "cancel_show": ["show_id"],
    "offer_discount": ["show_id", "deal_price"],
    "set_troupe_split": ["members"],
    "decide_pending_action": ["approve"],
    "set_availability": ["dates", "status"],
    "remember": ["key", "value"],
    "accept_request": ["request_id"],
    "send_counter_offer": ["request_id", "amount"],
    "decline_request": ["request_id"],
    "create_contract": ["request_id"],
    "confirm_contract": ["contract_id"],
    "cancel_contract": ["contract_id"],
    "send_payment_reminder": ["contract_id"],
    "translate_text": ["text", "target_language"],
    "draft_show_description": ["notes"],
}.items():
    required(_name, *_fields)


async def run_tool(ctx: Ctx, name: str, args: dict[str, Any]) -> dict[str, Any]:
    """Execute a tool call; errors come back as data so the model can recover."""
    t = REGISTRY.get(name)
    if not t:
        return {"error": "unknown_tool", "tool": name}
    try:
        async with ctx.conn.transaction():
            out = await t.handler(ctx, args or {})
        for card in ctx.cards:
            if card.get("type") == "approval" and card["action"].get("status") == "waiting":
                ctx.proposed.add(str(card["action"]["id"]))
        return out
    except AppError as e:
        return {"error": e.code, "message": e.message}
    except Exception as e:
        log.exception("tool %s failed", name)
        return {"error": "tool_failed", "message": str(e)[:200]}


def specs() -> list[ToolSpec]:
    return [t.spec for t in REGISTRY.values()]
