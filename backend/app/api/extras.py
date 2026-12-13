"""Experience extras (CLAUDE.md §5.1): story mode in any language, reviews, tips, follows,
guide bookings (customers + the guide's own screens) and referral partners."""

import asyncio
import json
import re
from datetime import UTC, datetime, timedelta
from typing import Any
from uuid import UUID

from fastapi import APIRouter, Request
from psycopg.types.json import Jsonb
from pydantic import BaseModel, Field

from app.agent.fmt import rupees, when
from app.api.shows_sql import localise
from app.core.errors import AppError, not_found
from app.core.security import Conn, Profile
from app.services import payments_razorpay as rzp
from app.services.booking import guide_amount, guide_hours
from app.services.languages import LANGUAGE_CODES
from app.services.notify import notify
from app.voice.translate import translate

router = APIRouter(tags=["extras"])
STORY_LANGS = list(LANGUAGE_CODES)


def _j(v: Any) -> Any:
    return json.loads(json.dumps(v, default=str))


# --- story mode ---------------------------------------------------------------------------


async def _translate_long(text: str, lang: str) -> str:
    """Sarvam translate in sentence-sized chunks (keeps each call short)."""
    parts, cur = [], ""
    for s in re.split(r"(?<=[.!?])\s+", text):
        if len(cur) + len(s) > 700 and cur:
            parts.append(cur)
            cur = s
        else:
            cur = f"{cur} {s}".strip()
    if cur:
        parts.append(cur)
    out = await asyncio.gather(*(translate(p, lang) for p in parts))
    return " ".join(out)


async def story_sections(
    conn: Conn, slug: str, lang: str
) -> tuple[list[dict[str, Any]], str, bool]:
    """Stored sections in `lang`; otherwise Sarvam-translated from English once and kept."""
    cur = await conn.execute("select story_sections from public.art_forms where slug = %s", (slug,))
    r = await cur.fetchone()
    if not r:
        raise not_found("art form")
    stories = r["story_sections"] or {}
    auto = set(stories.get("_auto", []))
    if lang in stories and lang != "_auto":
        return stories[lang], lang, lang in auto
    base = stories.get("en") or []
    if not base or lang == "en" or lang not in LANGUAGE_CODES:
        return base, "en", False
    try:
        titles = await asyncio.gather(*(translate(s["title"], lang) for s in base))
        texts = await asyncio.gather(*(_translate_long(s["text"], lang) for s in base))
    except AppError:
        return base, "en", False  # English is better than nothing
    out = [{**s, "title": t, "text": x} for s, t, x in zip(base, titles, texts, strict=True)]
    stories[lang] = out
    stories["_auto"] = sorted(auto | {lang})
    await conn.execute(
        "update public.art_forms set story_sections = %s where slug = %s", (Jsonb(stories), slug)
    )
    return out, lang, True


@router.get("/shows/{show_id}/story")
async def show_story(show_id: UUID, conn: Conn, lang: str = "en") -> dict[str, Any]:
    """The audio guide for one show: about this show, then the art form's story."""
    cur = await conn.execute(
        """select s.id, s.title, s.description, s.description_translations, s.art_form,
                  af.name as af_name, a.troupe_name
           from public.shows s join public.art_forms af on af.slug = s.art_form
           join public.artists a on a.id = s.artist_id where s.id = %s""",
        (show_id,),
    )
    s = await cur.fetchone()
    if not s:
        raise not_found("show")
    sections, used, auto = await story_sections(conn, s["art_form"], lang)
    about: list[dict[str, Any]] = []
    desc = (s["description_translations"] or {}).get(used) or s["description"]
    if desc:
        title = "About this show"
        if used != "en":
            try:
                title = await translate(title, used)
                if not (s["description_translations"] or {}).get(used):
                    desc = await _translate_long(desc, used)
            except AppError:
                pass
        about = [
            {"id": "about", "title": title, "text": f"{s['title']} — {s['troupe_name']}. {desc}"}
        ]
    return {
        "show": {"id": s["id"], "title": s["title"], "troupe": s["troupe_name"]},
        "art_form": {"slug": s["art_form"], "name": localise(s["af_name"], used)},
        "language": used,
        "auto_translated": auto,
        "languages": STORY_LANGS,
        "sections": about + sections,
    }


# --- reviews, follows --------------------------------------------------------------------------


async def _attended(conn: Conn, show_id: UUID, customer_id: Any) -> dict[str, Any]:
    cur = await conn.execute(
        """select s.id, s.title, s.starts_at, s.artist_id, a.profile_id as artist_profile
           from public.shows s join public.artists a on a.id = s.artist_id
           join public.bookings b on b.show_id = s.id
           where s.id = %s and b.customer_id = %s and b.status = 'confirmed' limit 1""",
        (show_id, customer_id),
    )
    s = await cur.fetchone()
    if not s:
        raise AppError(403, "not_attended", "Only people with a ticket to this show can do this.")
    return s


class ReviewIn(BaseModel):
    rating: int = Field(ge=1, le=5)
    text: str | None = Field(default=None, max_length=1000)
    language: str | None = None


@router.post("/shows/{show_id}/review")
async def review_show(
    show_id: UUID, body: ReviewIn, profile: Profile, conn: Conn
) -> dict[str, Any]:
    s = await _attended(conn, show_id, profile["id"])
    if s["starts_at"] > datetime.now(UTC):
        raise AppError(409, "not_yet", "You can review once the show has started.")
    await conn.execute(
        """insert into public.reviews (show_id, artist_id, customer_id, rating, text, language)
           values (%s, %s, %s, %s, %s, %s)
           on conflict (show_id, customer_id) do update
             set rating = excluded.rating, text = excluded.text, updated_at = now()""",
        (show_id, s["artist_id"], profile["id"], body.rating, body.text, body.language),
    )
    stars = "★" * body.rating
    await notify(conn, s["artist_profile"], kind="review", title=f"New review: {stars}",
                 body=(body.text or f"{body.rating} out of 5 for {s['title']}.")[:300],
                 data={"url": "/home"}, dedupe_key=f"review:{show_id}:{profile['id']}")  # fmt: skip
    return {"ok": True}


@router.get("/artists/{artist_id}/reviews")
async def artist_reviews(artist_id: UUID, conn: Conn, limit: int = 10) -> dict[str, Any]:
    cur = await conn.execute(
        """select r.rating, r.text, r.language, r.created_at, s.title as show_title,
                  split_part(coalesce(p.name, 'Guest'), ' ', 1) as name
           from public.reviews r left join public.shows s on s.id = r.show_id
           left join public.profiles p on p.id = r.customer_id
           where r.artist_id = %s order by r.created_at desc limit %s""",
        (artist_id, min(max(limit, 1), 50)),
    )
    items = await cur.fetchall()
    cur = await conn.execute(
        "select round(avg(rating)::numeric, 1)::float as rating, count(*)::int as n "
        "from public.reviews where artist_id = %s",
        (artist_id,),
    )
    agg = await cur.fetchone()
    return _j({"rating": agg["rating"], "count": agg["n"], "items": items})


@router.get("/me/follows")
async def my_follows(profile: Profile, conn: Conn) -> list[str]:
    cur = await conn.execute(
        "select artist_id from public.follows where customer_id = %s", (profile["id"],)
    )
    return [str(r["artist_id"]) for r in await cur.fetchall()]


@router.post("/artists/{artist_id}/follow")
async def follow(artist_id: UUID, profile: Profile, conn: Conn) -> dict[str, Any]:
    await conn.execute(
        "insert into public.follows (customer_id, artist_id) values (%s, %s) on conflict do nothing",
        (profile["id"], artist_id),
    )
    return {"following": True}


@router.delete("/artists/{artist_id}/follow")
async def unfollow(artist_id: UUID, profile: Profile, conn: Conn) -> dict[str, Any]:
    await conn.execute(
        "delete from public.follows where customer_id = %s and artist_id = %s",
        (profile["id"], artist_id),
    )
    return {"following": False}


# --- tips (UPI, TEST MODE) --------------------------------------------------------------------


class TipIn(BaseModel):
    show_id: UUID
    amount: int = Field(ge=10, le=10_000)
    message: str | None = Field(default=None, max_length=200)


@router.post("/tips", status_code=201)
async def start_tip(body: TipIn, profile: Profile, conn: Conn) -> dict[str, Any]:
    s = await _attended(conn, body.show_id, profile["id"])
    cur = await conn.execute(
        """insert into public.payments (type, amount, status, provider, test_mode, payer_id,
             payee_artist_id) values ('tip', %s, 'created', 'mock', true, %s, %s) returning id""",
        (body.amount, profile["id"], s["artist_id"]),
    )
    pay = await cur.fetchone()
    cur = await conn.execute(
        """insert into public.tips (artist_id, show_id, customer_id, amount, message, payment_id)
           values (%s, %s, %s, %s, %s, %s) returning id""",
        (s["artist_id"], body.show_id, profile["id"], body.amount, body.message, pay["id"]),
    )
    tip = await cur.fetchone()
    return {
        "tip_id": str(tip["id"]),
        "payment_id": str(pay["id"]),
        "amount": body.amount,
        "test_mode": True,
    }


async def tip_paid(conn: Conn, payment_id: Any, provider: str, ref: str) -> None:
    cur = await conn.execute(
        """update public.payments set status = 'paid', paid_at = now(), provider = %s,
             provider_ref = coalesce(%s, provider_ref)
           where id = %s and type = 'tip' and status <> 'paid' returning id""",
        (provider, ref, payment_id),
    )
    if not await cur.fetchone():
        return
    cur = await conn.execute(
        """select t.amount, t.message, s.title, a.profile_id, coalesce(p.name, 'A guest') as who
           from public.tips t join public.artists a on a.id = t.artist_id
           left join public.shows s on s.id = t.show_id
           left join public.profiles p on p.id = t.customer_id
           where t.payment_id = %s""",
        (payment_id,),
    )
    t = await cur.fetchone()
    body = f"{t['who']} tipped the troupe after {t['title'] or 'the show'}."
    if t["message"]:
        body += f" “{t['message']}”"
    await notify(conn, t["profile_id"], kind="tip", title=f"{rupees(t['amount'])} tip received",
                 body=body, data={"url": "/earnings"}, dedupe_key=f"tip:{payment_id}")  # fmt: skip


async def _my_tip(conn: Conn, tip_id: UUID, profile: dict[str, Any]) -> dict[str, Any]:
    cur = await conn.execute(
        "select * from public.tips where id = %s and customer_id = %s", (tip_id, profile["id"])
    )
    t = await cur.fetchone()
    if not t:
        raise not_found("tip")
    return t


@router.post("/tips/{tip_id}/pay/mock")
async def pay_tip_mock(tip_id: UUID, profile: Profile, conn: Conn) -> dict[str, Any]:
    t = await _my_tip(conn, tip_id, profile)
    await tip_paid(conn, t["payment_id"], "mock", f"mock_{str(t['payment_id'])[:12]}")
    return {"paid": True, "amount": t["amount"], "test_mode": True}


class RzpIn(BaseModel):
    return_url: str = Field(min_length=5, max_length=500)


@router.post("/tips/{tip_id}/pay/razorpay")
async def pay_tip_razorpay(
    tip_id: UUID, body: RzpIn, request: Request, profile: Profile, conn: Conn
) -> dict[str, Any]:
    from app.api.bookings import _safe_return_url

    if not rzp.enabled():
        raise AppError(503, "payments_unavailable", "Online payment is not available right now.")
    t = await _my_tip(conn, tip_id, profile)
    link = await rzp.create_link(
        amount_rupees=t["amount"],
        reference_id=f"tp_{str(t['payment_id']).replace('-', '')[:20]}_{int(datetime.now(UTC).timestamp())}",
        description="Tip for the artists (TEST MODE)",
        callback_url=str(request.url_for("razorpay_callback")),
        customer_name=profile.get("name"),
        customer_phone=profile.get("phone"),
    )
    await conn.execute(
        """update public.payments set provider = 'razorpay', status = 'pending', provider_ref = %s,
             metadata = metadata || %s where id = %s""",
        (link["id"], Jsonb({"return_url": _safe_return_url(body.return_url)}), t["payment_id"]),
    )
    return {"url": link["short_url"], "test_mode": True}


@router.get("/tips/{tip_id}")
async def get_tip(tip_id: UUID, profile: Profile, conn: Conn) -> dict[str, Any]:
    t = await _my_tip(conn, tip_id, profile)
    cur = await conn.execute("select status from public.payments where id = %s", (t["payment_id"],))
    return {
        "tip_id": str(tip_id),
        "amount": t["amount"],
        "paid": (await cur.fetchone())["status"] == "paid",
    }


# --- guide bookings (customers) ---------------------------------------------------------------


class GuideBookIn(BaseModel):
    guide_id: UUID
    slot_id: UUID
    language: str | None = None


GB_SELECT = """select gb.id, gb.guide_id, gb.starts_at, gb.hours, gb.language, gb.amount, gb.status,
       gb.payment_id, p.name as guide_name, g.languages, g.meeting_points,
       case when gb.status = 'confirmed' then p.phone end as guide_phone
from public.guide_bookings gb join public.guides g on g.id = gb.guide_id
join public.profiles p on p.id = g.profile_id"""


@router.post("/guide-bookings", status_code=201)
async def book_guide(body: GuideBookIn, profile: Profile, conn: Conn) -> dict[str, Any]:
    async with conn.transaction():
        cur = await conn.execute(
            """select gs.*, g.rate_hour, g.languages from public.guide_slots gs
               join public.guides g on g.id = gs.guide_id
               where gs.id = %s and gs.guide_id = %s for update of gs""",
            (body.slot_id, body.guide_id),
        )
        slot = await cur.fetchone()
        if not slot or slot["status"] != "open" or slot["starts_at"] <= datetime.now(UTC):
            raise AppError(409, "slot_taken", "That guide slot is no longer free.")
        # Another customer may be holding it while paying.
        cur = await conn.execute(
            """select 1 from public.guide_bookings where slot_id = %s
               and (status = 'confirmed' or (status = 'pending' and created_at > now() - interval '10 minutes'))""",
            (body.slot_id,),
        )
        if await cur.fetchone():
            raise AppError(409, "slot_taken", "That guide slot is no longer free.")
        hours = guide_hours(slot["starts_at"], slot["ends_at"])
        amount = guide_amount(slot["rate_hour"], hours)
        cur = await conn.execute(
            """insert into public.payments (type, amount, status, provider, test_mode, payer_id)
               values ('guide', %s, 'created', 'mock', true, %s) returning id""",
            (amount, profile["id"]),
        )
        pay = await cur.fetchone()
        lang = (
            body.language
            if body.language in slot["languages"]
            else (slot["languages"] or [None])[0]
        )
        cur = await conn.execute(
            """insert into public.guide_bookings (guide_id, slot_id, customer_id, starts_at, hours,
                 language, amount, status, payment_id)
               values (%s, %s, %s, %s, %s, %s, %s, 'pending', %s) returning id""",
            (
                body.guide_id,
                body.slot_id,
                profile["id"],
                slot["starts_at"],
                hours,
                lang,
                amount,
                pay["id"],
            ),
        )
        gb = await cur.fetchone()
    return await _gb_view(conn, gb["id"], profile)


async def _gb_view(conn: Conn, gb_id: Any, profile: dict[str, Any]) -> dict[str, Any]:
    cur = await conn.execute(
        GB_SELECT + " where gb.id = %s and gb.customer_id = %s", (gb_id, profile["id"])
    )
    r = await cur.fetchone()
    if not r:
        raise not_found("guide booking")
    return _j(r)


async def guide_booking_paid(conn: Conn, payment_id: Any, provider: str, ref: str) -> None:
    cur = await conn.execute(
        """update public.payments set status = 'paid', paid_at = now(), provider = %s,
             provider_ref = coalesce(%s, provider_ref)
           where id = %s and type = 'guide' and status <> 'paid' returning id""",
        (provider, ref, payment_id),
    )
    if not await cur.fetchone():
        return
    cur = await conn.execute(
        """update public.guide_bookings set status = 'confirmed' where payment_id = %s
           returning id, guide_id, slot_id, starts_at, hours, language, customer_id""",
        (payment_id,),
    )
    gb = await cur.fetchone()
    await conn.execute(
        "update public.guide_slots set status = 'booked' where id = %s", (gb["slot_id"],)
    )
    cur = await conn.execute(
        """select g.profile_id, gp.name as guide, coalesce(cp.name, 'A visitor') as who
           from public.guides g join public.profiles gp on gp.id = g.profile_id
           join public.profiles cp on cp.id = %s where g.id = %s""",
        (gb["customer_id"], gb["guide_id"]),
    )
    x = await cur.fetchone()
    await notify(conn, x["profile_id"], kind="booking", title="New guide booking",
                 body=f"{x['who']} booked you for {gb['hours']} h, {when(gb['starts_at'])}.",
                 data={"url": "/guide"}, dedupe_key=f"gb-guide:{gb['id']}")  # fmt: skip
    await notify(conn, gb["customer_id"], kind="booking", title="Guide booked",
                 body=f"{x['guide']} will meet you {when(gb['starts_at'])} for {gb['hours']} h.",
                 data={"url": "/tickets"}, dedupe_key=f"gb-customer:{gb['id']}")  # fmt: skip


@router.post("/guide-bookings/{gb_id}/pay/mock")
async def pay_guide_mock(gb_id: UUID, profile: Profile, conn: Conn) -> dict[str, Any]:
    gb = await _gb_view(conn, gb_id, profile)
    await guide_booking_paid(conn, gb["payment_id"], "mock", f"mock_{str(gb['payment_id'])[:12]}")
    return await _gb_view(conn, gb_id, profile)


@router.get("/guide-bookings")
async def my_guide_bookings(profile: Profile, conn: Conn) -> list[dict[str, Any]]:
    cur = await conn.execute(
        GB_SELECT
        + """ where gb.customer_id = %s and gb.status in ('confirmed', 'completed', 'cancelled')
                        and not exists (select 1 from public.bookings b where b.guide_booking_id = gb.id)
                      order by gb.starts_at desc limit 30""",
        (profile["id"],),
    )
    return _j(await cur.fetchall())


@router.post("/guide-bookings/{gb_id}/cancel")
async def cancel_guide_booking(gb_id: UUID, profile: Profile, conn: Conn) -> dict[str, Any]:
    gb = await _gb_view(conn, gb_id, profile)
    if gb["status"] != "confirmed":
        raise AppError(409, "show_closed", "This booking can no longer be changed.")
    if datetime.fromisoformat(gb["starts_at"]) - datetime.now(UTC) < timedelta(hours=2):
        raise AppError(409, "too_late_to_cancel", "It is too close to the start to cancel.")
    await conn.execute(
        "update public.guide_bookings set status = 'cancelled' where id = %s", (gb_id,)
    )
    await conn.execute(
        "update public.payments set status = 'refunded' where id = %s", (gb["payment_id"],)
    )
    await conn.execute(
        "update public.guide_slots set status = 'open' where id = (select slot_id from public.guide_bookings where id = %s)",
        (gb_id,),
    )
    return await _gb_view(conn, gb_id, profile)


# --- the guide's own screens -----------------------------------------------------------------------


async def _me_guide(conn: Conn, profile: dict[str, Any]) -> dict[str, Any]:
    if not profile.get("guide_id"):
        raise AppError(403, "not_a_guide", "This needs a guide account.")
    cur = await conn.execute(
        "select g.*, p.name from public.guides g join public.profiles p on p.id = g.profile_id where g.id = %s",
        (profile["guide_id"],),
    )
    g = await cur.fetchone()
    g.pop("home_location", None)
    return g


@router.get("/me/guide")
async def guide_home(profile: Profile, conn: Conn) -> dict[str, Any]:
    g = await _me_guide(conn, profile)
    cur = await conn.execute(
        """select id, starts_at, ends_at, status from public.guide_slots
           where guide_id = %s and ends_at > now() order by starts_at limit 60""",
        (g["id"],),
    )
    slots = await cur.fetchall()
    cur = await conn.execute(
        """select gb.id, gb.starts_at, gb.hours, gb.language, gb.amount, gb.status,
                  split_part(coalesce(p.name, 'Visitor'), ' ', 1) as customer,
                  case when gb.status = 'confirmed' then p.phone end as customer_phone,
                  s.title as show_title
           from public.guide_bookings gb join public.profiles p on p.id = gb.customer_id
           left join public.shows s on s.id = gb.show_id
           where gb.guide_id = %s and gb.status in ('confirmed', 'completed')
             and gb.starts_at > now() - interval '1 day'
           order by gb.starts_at limit 30""",
        (g["id"],),
    )
    bookings = await cur.fetchall()
    cur = await conn.execute(
        """select coalesce(sum(amount), 0)::int as earned from public.guide_bookings
           where guide_id = %s and status in ('confirmed', 'completed')
             and starts_at > now() - interval '7 days'""",
        (g["id"],),
    )
    return _j(
        {
            "guide": g,
            "slots": slots,
            "bookings": bookings,
            "week_earned": (await cur.fetchone())["earned"],
        }
    )


class GuidePatch(BaseModel):
    languages: list[str] | None = Field(default=None, max_length=11)
    areas: list[str] | None = Field(default=None, max_length=12)
    bio: str | None = Field(default=None, max_length=600)
    rate_hour: int | None = Field(default=None, ge=0, le=100_000)
    rate_day: int | None = Field(default=None, ge=0, le=500_000)
    meeting_points: list[dict[str, Any]] | None = Field(default=None, max_length=10)


@router.patch("/me/guide")
async def update_guide(body: GuidePatch, profile: Profile, conn: Conn) -> dict[str, Any]:
    g = await _me_guide(conn, profile)
    changes = body.model_dump(exclude_none=True)
    if "languages" in changes:
        changes["languages"] = [x for x in changes["languages"] if x in LANGUAGE_CODES]
    for k, v in changes.items():
        await conn.execute(
            f"update public.guides set {k} = %s, updated_at = now() where id = %s",  # noqa: S608 - k from a fixed model
            (Jsonb(v) if k == "meeting_points" else v, g["id"]),
        )
    return await guide_home(profile, conn)


class SlotIn(BaseModel):
    starts_at: datetime
    hours: float = Field(gt=0, le=12)


@router.post("/me/guide/slots", status_code=201)
async def add_slot(body: SlotIn, profile: Profile, conn: Conn) -> dict[str, Any]:
    g = await _me_guide(conn, profile)
    if body.starts_at <= datetime.now(UTC):
        raise AppError(409, "too_soon", "Pick a time in the future.")
    end = body.starts_at + timedelta(hours=body.hours)
    cur = await conn.execute(
        """select 1 from public.guide_slots where guide_id = %s and status <> 'blocked'
             and tstzrange(starts_at, ends_at) && tstzrange(%s, %s)""",
        (g["id"], body.starts_at, end),
    )
    if await cur.fetchone():
        raise AppError(409, "slot_overlap", "You already have a slot at that time.")
    await conn.execute(
        "insert into public.guide_slots (guide_id, starts_at, ends_at) values (%s, %s, %s)",
        (g["id"], body.starts_at, end),
    )
    return await guide_home(profile, conn)


@router.delete("/me/guide/slots/{slot_id}")
async def delete_slot(slot_id: UUID, profile: Profile, conn: Conn) -> dict[str, Any]:
    g = await _me_guide(conn, profile)
    cur = await conn.execute(
        "delete from public.guide_slots where id = %s and guide_id = %s and status = 'open' returning id",
        (slot_id, g["id"]),
    )
    if not await cur.fetchone():
        raise AppError(409, "slot_taken", "Booked slots can't be removed.")
    return await guide_home(profile, conn)


# --- referral partners -------------------------------------------------------------------------------


@router.get("/referrals/{code}")
async def referral_partner(code: str, conn: Conn) -> dict[str, Any]:
    cur = await conn.execute(
        "select name, type, code, area, fee_percent::float from public.referral_partners where upper(code) = upper(%s)",
        (code.strip(),),
    )
    p = await cur.fetchone()
    if not p:
        raise AppError(404, "invalid_referral", "That referral code was not found.")
    return p


async def record_referral(conn: Conn, booking_id: Any) -> None:
    """Booking confirmed with a partner's code → their declared fee is owed (from our share)."""
    await conn.execute(
        """insert into public.referral_earnings (partner_id, booking_id, amount)
           select rp.id, b.id, round(b.qty * b.price_each * rp.fee_percent / 100)::int
           from public.bookings b join public.referral_partners rp on upper(rp.code) = upper(b.referral_code)
           where b.id = %s and b.status = 'confirmed'
           on conflict (booking_id) do nothing""",
        (booking_id,),
    )


@router.get("/dev/referrals")
async def referral_overview(conn: Conn) -> list[dict[str, Any]]:
    """Demo view for partners: their QR code and what they've earned (TEST MODE)."""
    cur = await conn.execute(
        """select rp.name, rp.type, rp.code, rp.area, rp.fee_percent::float,
                  coalesce(sum(re.amount) filter (where re.status <> 'cancelled'), 0)::int as earned,
                  count(re.id) filter (where re.status <> 'cancelled')::int as bookings
           from public.referral_partners rp left join public.referral_earnings re on re.partner_id = rp.id
           group by rp.id order by rp.name"""
    )
    return _j(await cur.fetchall())


# --- reports of scam / fake shows -----------------------------------------------------------------

REPORTS_TO_HIDE = 3


class ReportIn(BaseModel):
    reason: str = Field(pattern="^(scam|did_not_happen|wrong_info|unsafe|other)$")
    details: str | None = Field(default=None, max_length=1000)


@router.post("/shows/{show_id}/report")
async def report_show(
    show_id: UUID, body: ReportIn, profile: Profile, conn: Conn
) -> dict[str, Any]:
    """Anyone signed in can report a show. Three different people hide it until reviewed."""
    cur = await conn.execute(
        """select s.id, s.title, s.hidden_for_review, a.profile_id as artist_profile
           from public.shows s join public.artists a on a.id = s.artist_id where s.id = %s""",
        (show_id,),
    )
    s = await cur.fetchone()
    if not s:
        raise not_found("show")
    if str(s["artist_profile"]) == str(profile["id"]):
        raise AppError(409, "own_show", "You can't report your own show.")
    await conn.execute(
        """insert into public.show_reports (show_id, reporter_id, reason, details)
           values (%s, %s, %s, %s)
           on conflict (show_id, reporter_id) do update
             set reason = excluded.reason, details = excluded.details, status = 'open', updated_at = now()""",
        (show_id, profile["id"], body.reason, body.details),
    )
    await conn.execute(
        "insert into public.audit_log (actor_id, action, data) values (%s, 'show.report', %s)",
        (profile["id"], Jsonb({"show_id": str(show_id), "reason": body.reason})),
    )
    cur = await conn.execute(
        "select count(distinct reporter_id)::int as n from public.show_reports where show_id = %s and status = 'open'",
        (show_id,),
    )
    n = (await cur.fetchone())["n"]
    hidden = s["hidden_for_review"]
    if n >= REPORTS_TO_HIDE and not hidden:
        await conn.execute(
            "update public.shows set hidden_for_review = true where id = %s", (show_id,)
        )
        hidden = True
        await notify(
            conn,
            s["artist_profile"],
            kind="info",
            title="Show under review",
            body=f"Some people reported “{s['title']}”. It is hidden from the app until we check it. We will contact you.",
            data={"url": f"/manage/{show_id}"},
            dedupe_key=f"under-review:{show_id}",
        )
    return {"reported": True, "hidden": hidden}


@router.get("/dev/reports")
async def list_reports(conn: Conn) -> list[dict[str, Any]]:
    """Demo moderation queue (Developer tools)."""
    cur = await conn.execute(
        """select s.id as show_id, s.title, s.status, s.hidden_for_review, a.troupe_name,
                  count(r.id) filter (where r.status = 'open')::int as open_reports,
                  array_agg(distinct r.reason) filter (where r.status = 'open') as reasons,
                  max(r.created_at) as last_report,
                  (array_agg(r.details order by r.created_at desc) filter (where r.details is not null))[1] as latest_details
           from public.show_reports r join public.shows s on s.id = r.show_id
           join public.artists a on a.id = s.artist_id
           group by s.id, a.troupe_name
           having count(r.id) filter (where r.status = 'open') > 0
           order by open_reports desc, last_report desc"""
    )
    return _j(await cur.fetchall())


class ResolveIn(BaseModel):
    action: str = Field(pattern="^(dismiss|remove)$")


@router.post("/dev/reports/{show_id}/resolve")
async def resolve_reports(show_id: UUID, body: ResolveIn, conn: Conn) -> dict[str, Any]:
    """Dismiss (show comes back) or remove the show (cancelled, every ticket refunded)."""
    from app.api.dev import _require_demo
    from app.api.shows import cancel_show
    from app.jobs.proactive import artist_actor

    _require_demo()
    if body.action == "dismiss":
        await conn.execute(
            "update public.shows set hidden_for_review = false where id = %s", (show_id,)
        )
        await conn.execute(
            "update public.show_reports set status = 'dismissed', updated_at = now() where show_id = %s and status = 'open'",
            (show_id,),
        )
        return {"ok": True, "action": "dismiss"}
    cur = await conn.execute("select artist_id, status from public.shows where id = %s", (show_id,))
    s = await cur.fetchone()
    if not s:
        raise not_found("show")
    if s["status"] in ("draft", "published"):
        await cancel_show(show_id, await artist_actor(conn, s["artist_id"]), conn)
    await conn.execute(
        "update public.show_reports set status = 'actioned', updated_at = now() where show_id = %s and status = 'open'",
        (show_id,),
    )
    await conn.execute(
        "insert into public.audit_log (action, data) values ('show.removed_after_reports', %s)",
        (Jsonb({"show_id": str(show_id)}),),
    )
    return {"ok": True, "action": "remove"}
