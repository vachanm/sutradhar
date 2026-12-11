"""Artist mode: onboarding, dashboard, earnings, troupe split, payouts, pricing."""

from typing import Any, Literal
from uuid import UUID

from fastapi import APIRouter, Query
from psycopg.types.json import Jsonb
from pydantic import BaseModel, Field

from app.api.shows import _audit
from app.api.shows_sql import localise, shape_show, show_select
from app.core.errors import AppError, not_found
from app.core.security import Artist, Conn, Profile
from app.services.languages import LANGUAGE_CODES
from app.services.pricing import suggest_price
from app.services.troupe import Member, split_amount, validate_shares

router = APIRouter(tags=["artist"])

WEEK_START = "(date_trunc('week', now() at time zone 'Asia/Kolkata') at time zone 'Asia/Kolkata')"
MONTH_START = "(date_trunc('month', now() at time zone 'Asia/Kolkata') at time zone 'Asia/Kolkata')"


# --- onboarding / profile ------------------------------------------------------


class ArtistIn(BaseModel):
    name: str = Field(min_length=2, max_length=80)
    troupe_name: str = Field(min_length=2, max_length=120)
    art_forms: list[str] = Field(min_length=1, max_length=6)
    troupe_size: int = Field(ge=1, le=200)
    lat: float = Field(ge=-90, le=90)
    lng: float = Field(ge=-180, le=180)
    travel_radius_km: int = Field(ge=0, le=3000)
    usual_fee: int | None = Field(default=None, ge=0, le=10_000_000)
    languages: list[str] = Field(default_factory=list, max_length=11)
    bio: str | None = Field(default=None, max_length=1000)


class ArtistPatch(BaseModel):
    troupe_name: str | None = Field(default=None, min_length=2, max_length=120)
    art_forms: list[str] | None = Field(default=None, min_length=1, max_length=6)
    troupe_size: int | None = Field(default=None, ge=1, le=200)
    travel_radius_km: int | None = Field(default=None, ge=0, le=3000)
    usual_fee: int | None = Field(default=None, ge=0, le=10_000_000)
    languages: list[str] | None = None
    bio: str | None = Field(default=None, max_length=1000)


async def _artist_out(conn: Conn, artist_id: UUID, lang: str = "en") -> dict[str, Any]:
    cur = await conn.execute(
        """select a.*, p.name, p.phone, ar.rating, ar.reviews,
                  extensions.st_y(a.home_location::extensions.geometry) as lat,
                  extensions.st_x(a.home_location::extensions.geometry) as lng
           from public.artists a join public.profiles p on p.id = a.profile_id
           left join public.artist_ratings ar on ar.artist_id = a.id
           where a.id = %s""",
        (artist_id,),
    )
    a = await cur.fetchone()
    if not a:
        raise not_found("artist")
    cur = await conn.execute(
        "select slug, name, icon from public.art_forms where slug = any(%s)", (a["art_forms"],)
    )
    forms = [
        {"slug": r["slug"], "name": localise(r["name"], lang), "icon": r["icon"]}
        for r in await cur.fetchall()
    ]
    cur = await conn.execute(
        "select id, name, phone, role, share_percent from public.troupe_members "
        "where artist_id = %s order by share_percent desc, name",
        (artist_id,),
    )
    members = [{**m, "share_percent": float(m["share_percent"])} for m in await cur.fetchall()]
    return {
        "id": a["id"],
        "name": a["name"],
        "phone": a["phone"],
        "troupe_name": a["troupe_name"],
        "art_forms": forms,
        "bio": a["bio"],
        "troupe_size": a["troupe_size"],
        "travel_radius_km": a["travel_radius_km"],
        "usual_fee": a["usual_fee"],
        "languages": a["languages"],
        "verified": a["verified"],
        "avatar": a["avatar_media"],
        "rating": float(a["rating"]) if a["rating"] is not None else None,
        "reviews": a["reviews"] or 0,
        "lat": a["lat"],
        "lng": a["lng"],
        "members": members,
    }


@router.post("/artists", status_code=201)
async def become_artist(body: ArtistIn, profile: Profile, conn: Conn) -> dict[str, Any]:
    if profile.get("artist_id"):
        raise AppError(409, "already_artist", "You already have an artist profile.")
    langs = [lang for lang in body.languages if lang in LANGUAGE_CODES]
    async with conn.transaction():
        cur = await conn.execute(
            "select count(*) as n from public.art_forms where slug = any(%s)", (body.art_forms,)
        )
        if (await cur.fetchone())["n"] != len(set(body.art_forms)):
            raise AppError(400, "invalid_art_form", "Choose art forms from the list.")
        await conn.execute(
            """update public.profiles set name = %s, role = 'artist',
                 home_location = public.geo_point(%s, %s) where id = %s""",
            (body.name, body.lat, body.lng, profile["id"]),
        )
        cur = await conn.execute(
            """insert into public.artists (profile_id, troupe_name, art_forms, bio, troupe_size,
                 home_location, travel_radius_km, usual_fee, languages)
               values (%s, %s, %s, %s, %s, public.geo_point(%s, %s), %s, %s, %s) returning id""",
            (
                profile["id"],
                body.troupe_name,
                body.art_forms,
                body.bio,
                body.troupe_size,
                body.lat,
                body.lng,
                body.travel_radius_km,
                body.usual_fee,
                langs,
            ),
        )
        artist_id = (await cur.fetchone())["id"]
        # Start with the leader holding 100%; the troupe split screen refines it.
        await conn.execute(
            "insert into public.troupe_members (artist_id, name, phone, role, share_percent) "
            "values (%s, %s, %s, 'Leader', 100)",
            (artist_id, body.name, profile["phone"]),
        )
        await _audit(conn, profile["id"], "artist.onboard", {"artist_id": str(artist_id)})
    return await _artist_out(conn, artist_id)


@router.get("/me/artist")
async def my_artist(artist: Artist, conn: Conn, lang: str = "en") -> dict[str, Any]:
    return await _artist_out(conn, artist["artist_id"], lang)


@router.patch("/me/artist")
async def update_artist(body: ArtistPatch, artist: Artist, conn: Conn) -> dict[str, Any]:
    changes = body.model_dump(exclude_unset=True)
    if "languages" in changes:
        changes["languages"] = [x for x in changes["languages"] or [] if x in LANGUAGE_CODES]
    if changes:
        sets = ", ".join(f"{k} = %({k})s" for k in changes)
        await conn.execute(
            f"update public.artists set {sets} where id = %(id)s",
            {**changes, "id": artist["artist_id"]},
        )
    return await _artist_out(conn, artist["artist_id"])


# --- dashboard ------------------------------------------------------------------


async def _balance(conn: Conn, artist_id: UUID) -> int:
    cur = await conn.execute(
        """select
             coalesce((select sum(round(st.revenue * s.artist_share_percent / 100))
                       from public.shows s join public.show_stats st on st.show_id = s.id
                       where s.artist_id = %(a)s and s.status in ('published', 'completed')
                         and s.starts_at < now()), 0)
           + coalesce((select sum(amount) from public.payments
                       where payee_artist_id = %(a)s and status = 'paid'
                         and type in ('advance', 'balance', 'tip')), 0)
           - coalesce((select sum(amount) from public.payouts
                       where artist_id = %(a)s and status <> 'failed'), 0) as balance""",
        {"a": artist_id},
    )
    return int((await cur.fetchone())["balance"])


@router.get("/me/dashboard")
async def dashboard(artist: Artist, conn: Conn, lang: str = "en") -> dict[str, Any]:
    aid = artist["artist_id"]
    cur = await conn.execute(
        f"""{show_select(False)}
            where s.artist_id = %(a)s and s.status = 'published'
              and s.starts_at + make_interval(mins => s.duration_min) > now()
            order by s.starts_at limit 1""",
        {"a": aid},
    )
    nxt = await cur.fetchone()
    cur = await conn.execute(
        f"""select
              coalesce(sum(round(st.revenue * s.artist_share_percent / 100)), 0)::int as earned,
              coalesce(sum(st.seats_sold), 0)::int as tickets,
              count(*) filter (where s.starts_at >= now())::int as upcoming
            from public.shows s join public.show_stats st on st.show_id = s.id
            where s.artist_id = %(a)s and s.status in ('published', 'completed')
              and s.starts_at >= {WEEK_START} and s.starts_at < {WEEK_START} + interval '7 days'""",
        {"a": aid},
    )
    week = await cur.fetchone()
    cur = await conn.execute(
        """select
             (select count(*) from public.shows where artist_id = %(a)s and status = 'draft')::int
               as drafts,
             (select count(*) from public.request_recipients
               where artist_id = %(a)s and status = 'new')::int as new_requests,
             (select count(*) from public.pending_actions
               where artist_id = %(a)s and status = 'waiting')::int as pending_approvals""",
        {"a": aid},
    )
    counts = await cur.fetchone()
    return {
        "artist": {
            "id": aid,
            "name": artist["name"],
            "troupe_name": (await _artist_out(conn, aid, lang))["troupe_name"],
        },
        "next_show": shape_show(nxt, lang, owner=True) if nxt else None,
        "week": week,
        "balance": await _balance(conn, aid),
        **counts,
    }


# --- earnings, troupe, payouts -------------------------------------------------------


@router.get("/me/earnings")
async def earnings(
    artist: Artist, conn: Conn, period: Literal["week", "month", "all"] = "week"
) -> dict[str, Any]:
    aid = artist["artist_id"]
    since = {"week": WEEK_START, "month": MONTH_START, "all": "'-infinity'::timestamptz"}[period]
    cur = await conn.execute(
        f"""select s.id as show_id, s.title, s.starts_at, s.status, st.seats_sold, st.revenue,
                   s.artist_share_percent, s.village_fund_percent
            from public.shows s join public.show_stats st on st.show_id = s.id
            where s.artist_id = %(a)s and s.status in ('published', 'completed')
              and s.starts_at >= {since} and st.seats_sold > 0
            order by s.starts_at desc""",
        {"a": aid},
    )
    shows = []
    for r in await cur.fetchall():
        gross = r["revenue"]
        artist_share = round(gross * float(r["artist_share_percent"]) / 100)
        village = round(gross * float(r["village_fund_percent"]) / 100)
        shows.append(
            {
                "show_id": r["show_id"],
                "title": r["title"],
                "starts_at": r["starts_at"],
                "status": r["status"],
                "tickets": r["seats_sold"],
                "gross": gross,
                "artist_share": artist_share,
                "village_fund": village,
                "platform": gross - artist_share - village,
            }
        )
    cur = await conn.execute(
        f"""select p.id, p.type, p.amount, p.paid_at, r.organisation
            from public.payments p
            left join public.contracts c on c.id = p.contract_id
            left join public.requests r on r.id = c.request_id
            where p.payee_artist_id = %(a)s and p.status = 'paid'
              and p.type in ('advance', 'balance', 'tip') and p.paid_at >= {since}
            order by p.paid_at desc""",
        {"a": aid},
    )
    private = await cur.fetchall()
    cur = await conn.execute(
        "select id, amount, split, status, test_mode, created_at from public.payouts "
        "where artist_id = %s order by created_at desc limit 10",
        (aid,),
    )
    payouts = await cur.fetchall()
    return {
        "period": period,
        "shows": shows,
        "private": private,
        "totals": {
            "gross": sum(s["gross"] for s in shows),
            "artist_share": sum(s["artist_share"] for s in shows),
            "village_fund": sum(s["village_fund"] for s in shows),
            "private": sum(p["amount"] for p in private),
            "earned": sum(s["artist_share"] for s in shows) + sum(p["amount"] for p in private),
        },
        "balance": await _balance(conn, aid),
        "payouts": payouts,
    }


class MemberIn(BaseModel):
    name: str = Field(min_length=1, max_length=80)
    phone: str | None = Field(default=None, max_length=20)
    role: str | None = Field(default=None, max_length=60)
    share_percent: float = Field(ge=0, le=100)


class TroupeIn(BaseModel):
    members: list[MemberIn] = Field(min_length=1, max_length=50)


@router.get("/me/troupe")
async def get_troupe(artist: Artist, conn: Conn) -> list[dict[str, Any]]:
    return (await _artist_out(conn, artist["artist_id"]))["members"]


@router.put("/me/troupe")
async def set_troupe(body: TroupeIn, artist: Artist, conn: Conn) -> list[dict[str, Any]]:
    validate_shares([Member(m.name, m.share_percent) for m in body.members])
    async with conn.transaction():
        await conn.execute(
            "delete from public.troupe_members where artist_id = %s", (artist["artist_id"],)
        )
        for m in body.members:
            await conn.execute(
                "insert into public.troupe_members (artist_id, name, phone, role, share_percent) "
                "values (%s, %s, %s, %s, %s)",
                (artist["artist_id"], m.name, m.phone, m.role, m.share_percent),
            )
        await _audit(
            conn, artist["id"], "troupe.split", {"members": [m.model_dump() for m in body.members]}
        )
    return (await _artist_out(conn, artist["artist_id"]))["members"]


@router.post("/me/payouts", status_code=201)
async def request_payout(artist: Artist, conn: Conn) -> dict[str, Any]:
    """TEST MODE payout of the whole available balance, split across the troupe."""
    aid = artist["artist_id"]
    async with conn.transaction():
        await conn.execute("select id from public.artists where id = %s for update", (aid,))
        amount = await _balance(conn, aid)
        if amount <= 0:
            raise AppError(409, "nothing_to_pay", "There is nothing to pay out yet.")
        members = (await _artist_out(conn, aid))["members"]
        split = split_amount(amount, [Member(m["name"], m["share_percent"]) for m in members])
        cur = await conn.execute(
            """insert into public.payouts (artist_id, amount, split, status, test_mode)
               values (%s, %s, %s, 'paid', true) returning *""",
            (aid, amount, Jsonb(split)),
        )
        payout = await cur.fetchone()
        await conn.execute(
            """insert into public.payments (type, amount, status, provider, test_mode,
                 payee_artist_id, paid_at, metadata)
               values ('payout', %s, 'paid', 'mock', true, %s, now(), %s)""",
            (amount, aid, Jsonb({"payout_id": str(payout["id"])})),
        )
        await _audit(conn, artist["id"], "payout.request", {"amount": amount})
    return payout


# --- one show (artist view) -------------------------------------------------------


@router.get("/me/shows/{show_id}")
async def my_show(show_id: UUID, artist: Artist, conn: Conn, lang: str = "en") -> dict[str, Any]:
    cur = await conn.execute(
        f"{show_select(False)} where s.id = %(id)s and s.artist_id = %(a)s",
        {"id": show_id, "a": artist["artist_id"]},
    )
    row = await cur.fetchone()
    if not row:
        raise not_found("show")
    cur = await conn.execute(
        """select b.id, b.qty, b.amount, b.status, b.created_at, p.name, t.serial_no,
                  t.checked_in_at
           from public.bookings b join public.profiles p on p.id = b.customer_id
           left join public.tickets t on t.booking_id = b.id
           where b.show_id = %s and b.status in ('confirmed', 'refunded')
           order by b.created_at desc""",
        (show_id,),
    )
    return {
        **shape_show(row, lang, owner=True),
        "venue_id": row["venue_id"],
        "description_raw": row["description"],
        "bookings": await cur.fetchall(),
    }


# --- fair price ------------------------------------------------------------------------


@router.get("/pricing/suggest")
async def pricing_suggest(
    artist: Artist,
    conn: Conn,
    art_form: str,
    venue_id: UUID,
    seats: int = Query(ge=1, le=5000),
) -> dict[str, Any]:
    cur = await conn.execute(
        """select a.troupe_size,
                  coalesce(extensions.st_distance(a.home_location, v.location) / 1000.0, 0) as km
           from public.artists a, public.venues v where a.id = %s and v.id = %s""",
        (artist["artist_id"], venue_id),
    )
    base = await cur.fetchone()
    if not base:
        raise not_found("venue")
    cur = await conn.execute(
        """select s.price from public.shows s join public.venues v on v.id = s.venue_id
           where s.art_form = %s and s.status in ('published', 'completed')
             and s.starts_at > now() - interval '90 days'
             and extensions.st_dwithin(v.location,
                 (select location from public.venues where id = %s), 150000)""",
        (art_form, venue_id),
    )
    prices = [r["price"] for r in await cur.fetchall()]
    s = suggest_price(
        troupe_size=base["troupe_size"] or 1,
        seats=seats,
        travel_km=float(base["km"]),
        similar_prices=prices,
    )
    return {**s.to_dict(), "travel_km": round(float(base["km"]), 1)}


@router.get("/me/profile-summary")
async def profile_summary(profile: Profile) -> dict[str, Any]:
    """Lightweight: which modes this account can use."""
    return {"artist_id": profile.get("artist_id"), "guide_id": profile.get("guide_id")}
