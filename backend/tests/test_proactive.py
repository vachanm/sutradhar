"""Proactive jobs (CLAUDE.md §6.5) against the real schema, always rolled back."""

from datetime import UTC, datetime, timedelta

import psycopg
import pytest
from psycopg.rows import dict_row

from app.agent import actions
from app.core.config import get_settings
from app.jobs import proactive
from app.services import notify as notify_mod

pytestmark = pytest.mark.anyio
RAJAN = "10000000-0000-0000-0000-000000000001"
TOURIST = "10000000-0000-0000-0000-000000000101"
ROHAN = "10000000-0000-0000-0000-000000000202"
FIRE_AND_STEEL = "40000000-0000-0000-0000-000000000001"
BALANCE = "63000000-0000-0000-0000-000000000002"


@pytest.fixture
def anyio_backend():
    return "asyncio"


@pytest.fixture(autouse=True)
def no_network(monkeypatch):
    async def same(text, lang):
        return text

    async def no_push(messages):
        return [{"status": "ok"} for _ in messages]

    monkeypatch.setattr(notify_mod, "_localise", same)
    monkeypatch.setattr(notify_mod.push, "send", no_push)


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


@pytest.fixture(autouse=True)
async def clean_slate(conn):
    """Ignore whatever the live scheduler did today (all rolled back afterwards)."""
    await conn.execute(
        "update public.pending_actions set status = 'expired' "
        "where tool = 'offer_discount' and status = 'waiting'"
    )
    await conn.execute(
        "update public.shows set deal_active = false where id = %s", (FIRE_AND_STEEL,)
    )
    await conn.execute("delete from public.notifications")


async def notes(conn, profile_id, kind=None):
    cur = await conn.execute(
        "select * from public.notifications where profile_id = %s"
        + (" and kind = %s" if kind else "")
        + " order by created_at",
        (profile_id, kind) if kind else (profile_id,),
    )
    return await cur.fetchall()


async def test_deal_price_is_friendly():
    assert proactive.deal_price(400) == 300
    assert proactive.deal_price(450) == 300
    assert proactive.deal_price(250) == 150
    assert proactive.deal_price(120) == 90


async def test_unsold_seats_proposes_once_and_waits_for_yes(conn):
    now = datetime.now(UTC)
    n = await proactive.unsold_seats(conn, now, window_h=24)
    assert n >= 1
    cur = await conn.execute(
        "select * from public.pending_actions where args->>'_key' = %s",
        (f"deal:{FIRE_AND_STEEL}",),
    )
    pa = await cur.fetchone()
    assert pa["tool"] == "offer_discount" and pa["status"] == "waiting"
    assert pa["args"]["deal_price"] == 300
    assert "Offer them at ₹300 instead of ₹400" in pa["summary"]
    cur = await conn.execute(
        "select deal_active from public.shows where id = %s", (FIRE_AND_STEEL,)
    )
    assert (await cur.fetchone())["deal_active"] is False  # nothing happens without a yes
    assert any(x["kind"] == "agent" for x in await notes(conn, RAJAN))
    # Running again proposes nothing new.
    assert await proactive.unsold_seats(conn, now, window_h=24) == 0


async def test_yes_publishes_the_deal_and_tells_nearby_customers(conn):
    await conn.execute(
        """insert into public.devices (install_id, profile_id, platform, location)
           values ('test-install-1', %s, 'android', public.geo_point(10.0889, 77.0595))""",
        (TOURIST,),
    )
    await proactive.unsold_seats(conn, datetime.now(UTC), window_h=24)
    cur = await conn.execute(
        "select id from public.pending_actions where args->>'_key' = %s",
        (f"deal:{FIRE_AND_STEEL}",),
    )
    action_id = (await cur.fetchone())["id"]
    cur = await conn.execute(
        "select p.*, a.id as artist_id from public.profiles p join public.artists a "
        "on a.profile_id = p.id where p.id = %s",
        (RAJAN,),
    )
    artist = await cur.fetchone()
    out = await actions.decide(
        conn, artist=artist, action_id=action_id, approve=True, lang="en", via="voice"
    )
    assert out["status"] == "executed" and out["result"]["customers_told"] == 1
    cur = await conn.execute(
        "select deal_active, deal_price from public.shows where id = %s", (FIRE_AND_STEEL,)
    )
    s = await cur.fetchone()
    assert s["deal_active"] and s["deal_price"] == 300
    deals = await notes(conn, TOURIST, "deal")
    assert len(deals) == 1 and deals[0]["data"]["url"] == f"/show/{FIRE_AND_STEEL}"


async def test_payment_follow_up_trail_and_escalation(conn):
    cur = await conn.execute(
        "select event_date from public.contracts where id = '62000000-0000-0000-0000-000000000002'"
    )
    event = (await cur.fetchone())["event_date"]
    # Day 8: reminders for day 3 and 7 already went out in the seed → nothing new.
    assert await proactive.payment_followups(conn, event + timedelta(days=8)) == 0
    # Day 14: final reminder to the organiser + escalation to the artist.
    assert await proactive.payment_followups(conn, event + timedelta(days=14)) == 1
    cur = await conn.execute(
        "select day_after_event, channel from public.payment_reminders where payment_id = %s "
        "order by day_after_event, channel",
        (BALANCE,),
    )
    trail = [(r["day_after_event"], r["channel"]) for r in await cur.fetchall()]
    assert trail == [(3, "in_app"), (7, "push"), (14, "escalation"), (14, "push")]
    assert any("Final reminder" in x["body"] for x in await notes(conn, ROHAN, "payment"))
    assert any(x["kind"] == "payment" for x in await notes(conn, RAJAN))
    # Idempotent.
    assert await proactive.payment_followups(conn, event + timedelta(days=15)) == 0


async def test_reminders_and_weekly_summary_are_sent_once(conn):
    now = datetime.now(UTC)
    first = await proactive.show_reminders(conn, now)
    assert first >= 1
    assert await proactive.show_reminders(conn, now) == 0
    assert await proactive.weekly_summary(conn, now) >= 1
    assert await proactive.weekly_summary(conn, now) == 0
    assert any(x["kind"] == "summary" for x in await notes(conn, RAJAN))


async def test_booking_confirmed_tells_customer_and_artist(conn):
    cur = await conn.execute(
        "select id from public.bookings where status = 'confirmed' and customer_id is not null limit 1"
    )
    b = await cur.fetchone()
    await proactive.booking_confirmed(conn, b["id"])
    await proactive.booking_confirmed(conn, b["id"])  # deduped
    cur = await conn.execute(
        "select count(*) as n from public.notifications where dedupe_key in (%s, %s)",
        (f"booked:{b['id']}", f"newbooking:{b['id']}"),
    )
    assert (await cur.fetchone())["n"] == 2


async def test_one_deal_question_per_artist_at_a_time(conn):
    now = datetime.now(UTC)
    await proactive.unsold_seats(conn, now, window_h=24)
    cur = await conn.execute(
        "select args->>'show_id' as show_id from public.pending_actions pa "
        "join public.artists a on a.id = pa.artist_id "
        "where a.profile_id = %s and pa.tool = 'offer_discount' and pa.status = 'waiting'",
        (RAJAN,),
    )
    waiting = await cur.fetchall()
    assert [w["show_id"] for w in waiting] == [FIRE_AND_STEEL]
