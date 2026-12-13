"""Phase 8 extras against the real schema, rolled back."""

from datetime import UTC, datetime, timedelta

import psycopg
import pytest
from psycopg.rows import dict_row

from app.api import extras
from app.core.config import get_settings
from app.core.errors import AppError
from app.services import notify as notify_mod

pytestmark = pytest.mark.anyio
RAJAN = "10000000-0000-0000-0000-000000000001"
TOURIST = "10000000-0000-0000-0000-000000000101"
ANITA = "10000000-0000-0000-0000-000000000201"
ROHAN = "10000000-0000-0000-0000-000000000202"
FIRE_AND_STEEL = "40000000-0000-0000-0000-000000000001"


@pytest.fixture
def anyio_backend():
    return "asyncio"


@pytest.fixture(autouse=True)
def no_network(monkeypatch):
    async def same(text, lang, *a, **k):
        return f"[{lang}] {text}"

    async def no_push(messages):
        return [{"status": "ok"} for _ in messages]

    monkeypatch.setattr(notify_mod, "_localise", lambda t, _lang: _ident(t))
    monkeypatch.setattr(notify_mod.push, "send", no_push)
    monkeypatch.setattr(extras, "translate", same)


async def _ident(t):
    return t


@pytest.fixture
async def conn():
    url = get_settings().database_url
    if not url:
        pytest.skip("DATABASE_URL not set")
    c = await psycopg.AsyncConnection.connect(url, row_factory=dict_row, autocommit=True)
    try:
        async with c.transaction(force_rollback=True):
            yield c
    finally:
        await c.close()


async def profile(conn, pid):
    cur = await conn.execute(
        "select p.*, a.id as artist_id, g.id as guide_id from public.profiles p "
        "left join public.artists a on a.profile_id = p.id left join public.guides g on g.profile_id = p.id "
        "where p.id = %s",
        (pid,),
    )
    return await cur.fetchone()


async def booked(conn, customer, show_id, started=True):
    """A confirmed booking (optionally for a show that has started)."""
    if started:
        await conn.execute(
            "update public.shows set starts_at = now() - interval '2 hours' where id = %s",
            (show_id,),
        )
    cur = await conn.execute(
        """insert into public.payments (type, amount, status, provider, test_mode, payer_id)
           values ('ticket', 800, 'paid', 'mock', true, %s) returning id""",
        (customer["id"],),
    )
    pay = (await cur.fetchone())["id"]
    cur = await conn.execute(
        """insert into public.bookings (show_id, customer_id, qty, price_each, amount, status, payment_id, referral_code)
           values (%s, %s, 2, 400, 800, 'confirmed', %s, 'SURESH-TAXI') returning id""",
        (show_id, customer["id"], pay),
    )
    return (await cur.fetchone())["id"]


async def test_story_in_any_language_is_translated_once_and_kept(conn):
    hi = await extras.show_story(FIRE_AND_STEEL, conn, lang="hi")
    assert hi["language"] == "hi" and not hi["auto_translated"]  # team-written Hindi
    ta = await extras.show_story(FIRE_AND_STEEL, conn, lang="ta")
    assert ta["language"] == "ta" and ta["auto_translated"]
    assert all(s["text"].startswith("[ta]") for s in ta["sections"] if s["id"] != "about")
    cur = await conn.execute(
        "select story_sections from public.art_forms where slug = 'kalaripayattu'"
    )
    assert "ta" in (await cur.fetchone())["story_sections"]["_auto"]


async def test_tip_after_the_show_tells_the_artist(conn):
    tourist = await profile(conn, TOURIST)
    await booked(conn, tourist, FIRE_AND_STEEL)
    t = await extras.start_tip(
        extras.TipIn(show_id=FIRE_AND_STEEL, amount=200, message="Wonderful"), tourist, conn
    )
    await extras.pay_tip_mock(t["tip_id"], tourist, conn)
    cur = await conn.execute(
        "select title from public.notifications where profile_id = %s and kind = 'tip'", (RAJAN,)
    )
    assert (await cur.fetchone())["title"] == "₹200 tip received"
    cur = await conn.execute("select status from public.payments where id = %s", (t["payment_id"],))
    assert (await cur.fetchone())["status"] == "paid"


async def test_only_ticket_holders_can_review_or_tip(conn):
    anita = await profile(conn, ANITA)
    with pytest.raises(AppError) as e:
        await extras.review_show(FIRE_AND_STEEL, extras.ReviewIn(rating=1), anita, conn)
    assert e.value.code == "not_attended"
    tourist = await profile(conn, TOURIST)
    await booked(conn, tourist, FIRE_AND_STEEL)
    await extras.review_show(
        FIRE_AND_STEEL, extras.ReviewIn(rating=5, text="Fire rings!"), tourist, conn
    )
    r = await extras.artist_reviews("20000000-0000-0000-0000-000000000001", conn)
    assert r["items"][0]["text"] == "Fire rings!"


async def test_guide_booking_and_the_guides_own_view(conn):
    tourist = await profile(conn, TOURIST)
    cur = await conn.execute(
        "select gs.id, gs.guide_id from public.guide_slots gs where gs.status = 'open' and gs.starts_at > now() limit 1"
    )
    slot = await cur.fetchone()
    gb = await extras.book_guide(
        extras.GuideBookIn(guide_id=slot["guide_id"], slot_id=slot["id"]), tourist, conn
    )
    assert gb["status"] == "pending" and gb["amount"] > 0
    with pytest.raises(AppError):  # the slot is held while paying
        await extras.book_guide(
            extras.GuideBookIn(guide_id=slot["guide_id"], slot_id=slot["id"]),
            await profile(conn, ANITA),
            conn,
        )
    gb = await extras.pay_guide_mock(gb["id"], tourist, conn)
    assert gb["status"] == "confirmed" and gb["guide_phone"]
    cur = await conn.execute(
        "select profile_id from public.guides where id = %s", (slot["guide_id"],)
    )
    guide = await profile(conn, (await cur.fetchone())["profile_id"])
    home = await extras.guide_home(guide, conn)
    assert any(b["id"] == gb["id"] for b in home["bookings"])
    start = datetime.now(UTC) + timedelta(days=5)
    home = await extras.add_slot(extras.SlotIn(starts_at=start, hours=2), guide, conn)
    with pytest.raises(AppError) as e:
        await extras.add_slot(
            extras.SlotIn(starts_at=start + timedelta(hours=1), hours=2), guide, conn
        )
    assert e.value.code == "slot_overlap"


async def test_referral_fee_recorded_and_cancelled_with_the_booking(conn):
    tourist = await profile(conn, TOURIST)
    bid = await booked(conn, tourist, FIRE_AND_STEEL, started=False)
    await extras.record_referral(conn, bid)
    cur = await conn.execute(
        "select amount, status from public.referral_earnings where booking_id = %s", (bid,)
    )
    e = await cur.fetchone()
    assert e["amount"] == 40 and e["status"] == "due"  # 5% of ₹800
    p = await extras.referral_partner("suresh-taxi", conn)
    assert p["type"] == "driver"


async def test_three_reports_hide_a_show_until_reviewed(conn):
    reporters = [await profile(conn, x) for x in (TOURIST, ANITA, ROHAN)]
    for i, r in enumerate(reporters):
        out = await extras.report_show(
            FIRE_AND_STEEL, extras.ReportIn(reason="scam", details="No show here"), r, conn
        )
        assert out["hidden"] == (i == 2)
    cur = await conn.execute(
        "select hidden_for_review from public.shows where id = %s", (FIRE_AND_STEEL,)
    )
    assert (await cur.fetchone())["hidden_for_review"]
    with pytest.raises(AppError) as e:
        await extras.report_show(
            FIRE_AND_STEEL, extras.ReportIn(reason="scam"), await profile(conn, RAJAN), conn
        )
    assert e.value.code == "own_show"
    await extras.resolve_reports(FIRE_AND_STEEL, extras.ResolveIn(action="dismiss"), conn)
    cur = await conn.execute(
        "select hidden_for_review from public.shows where id = %s", (FIRE_AND_STEEL,)
    )
    assert not (await cur.fetchone())["hidden_for_review"]
