"""Private bookings + contracts (CLAUDE.md §5.2, §6.4) against the real schema, rolled back."""

from datetime import date, timedelta

import psycopg
import pytest
from psycopg.rows import dict_row

from app.agent import actions
from app.agent import tools as tools_mod
from app.agent.llm import LLMReply, ToolCall
from app.agent.loop import run_turn
from app.api import private
from app.core.config import get_settings
from app.core.errors import AppError
from app.services import contracts as cdoc
from app.services import notify as notify_mod
from app.services import otp

pytestmark = pytest.mark.anyio
RAJAN = "10000000-0000-0000-0000-000000000001"
ANITA = "10000000-0000-0000-0000-000000000201"
SCHOOL_REQUEST = "60000000-0000-0000-0000-000000000001"


@pytest.fixture
def anyio_backend():
    return "asyncio"


@pytest.fixture(autouse=True)
def no_network(monkeypatch):
    async def same(text, lang, *a, **k):
        return text

    async def no_push(messages):
        return [{"status": "ok"} for _ in messages]

    monkeypatch.setattr(notify_mod, "_localise", same)
    monkeypatch.setattr(notify_mod.push, "send", no_push)
    monkeypatch.setattr(actions, "translate", same)


@pytest.fixture
async def conn():
    url = get_settings().database_url
    if not url:
        pytest.skip("DATABASE_URL not set")
    c = await psycopg.AsyncConnection.connect(url, row_factory=dict_row, autocommit=True)
    try:
        async with c.transaction(force_rollback=True):
            await c.execute("delete from public.otp_challenges")
            yield c
    finally:
        await c.close()


async def profile(conn, pid):
    cur = await conn.execute(
        "select p.*, a.id as artist_id from public.profiles p "
        "left join public.artists a on a.profile_id = p.id where p.id = %s",
        (pid,),
    )
    return await cur.fetchone()


class FakeLLM:
    name = "fake"

    def __init__(self, script):
        self.script = list(script)

    def user_message(self, text):
        return [{"role": "user", "content": text}]

    def tool_results(self, results):
        return [{"role": "tool", "tool_call_id": c.id, "content": str(r)} for c, r in results]

    async def complete(self, system, history, tools, max_tokens=800):
        r = self.script.pop(0) if self.script else LLMReply(text="ok")
        r.native = {"role": "assistant", "content": r.text or ""}
        return r


def call(name, **args):
    return LLMReply(text=None, tool_calls=[ToolCall(f"c_{name}", name, args)])


async def contract_for(conn, request_id):
    cur = await conn.execute("select * from public.contracts where request_id = %s", (request_id,))
    return await cur.fetchone()


async def test_school_request_to_signed_contract_and_paid_advance(conn):
    rajan = await profile(conn, RAJAN)
    anita = await profile(conn, ANITA)
    inbox = await private.artist_inbox(rajan, conn, "new")
    assert any(r["id"] == SCHOOL_REQUEST for r in inbox)

    # Voice: "accept the school request" → approval → "haan" → deal at budget → contract draft.
    llm = FakeLLM([call("accept_request", request_id=SCHOOL_REQUEST), LLMReply(text="Accept it?")])
    first = await run_turn(conn, rajan, "accept the school request", lang="en", provider=llm)
    assert first.pending and first.pending[0]["tool"] == "accept_request"
    await run_turn(conn, rajan, "haan", lang="en", provider=FakeLLM([LLMReply(text="Done")]))
    c = await contract_for(conn, SCHOOL_REQUEST)
    assert c["status"] == "draft" and c["fee"] == 25000 and c["advance_percent"] == 30
    assert c["terms"]["advance"] == 7500 and c["terms"]["balance"] == 17500

    # The contract waits for Yes + OTP. A spoken yes alone does not sign it.
    turn = await run_turn(
        conn, rajan, "haan", lang="en", provider=FakeLLM([LLMReply(text="Type the code")])
    )
    assert any(card["type"] == "approval" and card["action"]["requires_otp"] for card in turn.cards)
    assert (await contract_for(conn, SCHOOL_REQUEST))["status"] == "draft"

    cur = await conn.execute(
        "select id from public.pending_actions where tool = 'confirm_contract' and status = 'waiting'"
    )
    pa = (await cur.fetchone())["id"]
    with pytest.raises(AppError) as e:
        await actions.decide(conn, artist=rajan, action_id=pa, approve=True, lang="en", via="tap")
    assert e.value.code == "otp_required"
    await otp.issue(conn, rajan["phone"])
    with pytest.raises(AppError) as e:
        await actions.decide(
            conn, artist=rajan, action_id=pa, approve=True, lang="en", via="tap", otp_code="000000"
        )
    assert e.value.code == "wrong_code"
    out = await actions.decide(
        conn, artist=rajan, action_id=pa, approve=True, lang="en", via="tap", otp_code="123456"
    )
    assert out["status"] == "executed"
    c = await contract_for(conn, SCHOOL_REQUEST)
    assert c["status"] == "artist_signed" and c["otp_verified"] and c["artist_confirmed_at"]

    # Organiser signs → advance + balance payments; pays the advance (TEST MODE).
    view = await private.organiser_sign(c["id"], anita, conn)
    assert view["contract"]["status"] == "signed" and view["status"] == "contracted"
    pays = {p["type"]: p for p in view["contract"]["payments"]}
    assert pays["advance"]["amount"] == 7500 and pays["balance"]["amount"] == 17500
    view = await private.pay_contract_mock(c["id"], private.PayIn(kind="advance"), anita, conn)
    pays = {p["type"]: p for p in view["contract"]["payments"]}
    assert pays["advance"]["status"] == "paid" and pays["balance"]["status"] == "pending"
    cur = await conn.execute(
        "select title from public.notifications where profile_id = %s and title = 'Advance received'",
        (RAJAN,),
    )
    assert await cur.fetchone()
    pdf = cdoc.render_pdf(await contract_for(conn, SCHOOL_REQUEST))
    assert pdf[:4] == b"%PDF"


async def test_counter_offer_waits_for_the_organiser(conn):
    rajan = await profile(conn, RAJAN)
    anita = await profile(conn, ANITA)
    body = private.RequestIn(
        event_type="Annual day", organisation="Hillview Public School", art_form="kalaripayattu",
        event_date=date.today() + timedelta(days=40), budget=10000, audience_size=200,
        location_text="Munnar", lat=10.0889, lng=77.0595,
    )  # fmt: skip
    req = await private.create_request(body, anita, conn)
    assert req["sent_to"] >= 1
    out = await private.artist_quote(
        conn, rajan, req["id"], amount=15000, message="Five performers"
    )
    assert out["deal"] is False
    view = await private.get_request(req["id"], anita, conn)
    assert view["status"] == "quoted" and view["contract"] is None
    q = view["quotes"][-1]
    assert q["amount"] == 15000 and q["status"] == "pending"
    view = await private.accept_quote(conn, anita, q["id"])
    assert view["contract"]["status"] == "draft" and view["contract"]["fee"] == 15000


async def test_artist_cancel_refunds_and_offers_substitutes(conn):
    rajan = await profile(conn, RAJAN)
    anita = await profile(conn, ANITA)
    await private.artist_quote(conn, rajan, SCHOOL_REQUEST)
    c = await contract_for(conn, SCHOOL_REQUEST)
    await private.artist_sign(conn, rajan, c["id"], via="test")
    await private.organiser_sign(c["id"], anita, conn)
    await private.pay_contract_mock(c["id"], private.PayIn(kind="advance"), anita, conn)
    out = await private.artist_cancel_contract(conn, rajan, c["id"], via="test")
    assert out["cancelled"]
    view = await private.get_request(SCHOOL_REQUEST, anita, conn)
    assert view["status"] == "open" and view["contract"]["status"] == "cancelled"
    pays = {p["type"]: p["status"] for p in view["contract"]["payments"]}
    assert pays["advance"] == "refunded"
    subs = view["details"].get("substitutes", [])
    assert all(s["artist_id"] != str(rajan["artist_id"]) for s in subs)
    if subs:  # organiser accepts a substitute → it lands in that troupe's inbox
        view = await private.invite_substitute(
            SCHOOL_REQUEST, private.InviteIn(artist_id=subs[0]["artist_id"]), anita, conn
        )
        cur = await conn.execute(
            "select status from public.request_recipients where request_id = %s and artist_id = %s",
            (SCHOOL_REQUEST, subs[0]["artist_id"]),
        )
        assert (await cur.fetchone())["status"] == "new"


async def test_wrong_codes_are_counted(conn):
    phone = "+919000000001"
    await otp.issue(conn, phone)
    for _ in range(otp.MAX_ATTEMPTS):
        with pytest.raises(AppError):
            await otp.check(conn, phone, "999999")
    with pytest.raises(AppError) as e:
        await otp.check(conn, phone, "123456")
    assert e.value.code == "too_many_attempts"


async def test_requests_never_leak_organiser_phone_before_signing(conn):
    rajan = await profile(conn, RAJAN)
    view = await private.artist_request(SCHOOL_REQUEST, rajan, conn)
    assert "phone" not in (view["details"] or {})
    assert tools_mod.REGISTRY["confirm_contract"].kind == "approval"
