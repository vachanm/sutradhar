"""Approval gates (CLAUDE.md §6.4) against the real schema, always rolled back.

A scripted fake LLM drives the loop, so these test our rules, not the model.
"""

from datetime import datetime, timedelta
from typing import Any

import psycopg
import pytest
from psycopg.rows import dict_row

from app.agent import actions
from app.agent.fmt import IST
from app.agent.llm import LLMReply, ToolCall
from app.agent.loop import run_turn
from app.core.config import get_settings
from app.core.errors import AppError

pytestmark = pytest.mark.anyio
RAJAN = "10000000-0000-0000-0000-000000000001"


@pytest.fixture
def anyio_backend():
    return "asyncio"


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


@pytest.fixture
async def artist(conn):
    cur = await conn.execute(
        "select p.*, a.id as artist_id from public.profiles p "
        "join public.artists a on a.profile_id = p.id where p.id = %s",
        (RAJAN,),
    )
    return await cur.fetchone()


class FakeLLM:
    """Plays back scripted replies; records what it was asked."""

    name = "fake"

    def __init__(self, script: list[LLMReply]):
        self.script = list(script)
        self.calls = 0

    def user_message(self, text: str) -> list[dict[str, Any]]:
        return [{"role": "user", "content": text}]

    def tool_results(self, results):
        return [{"role": "tool", "tool_call_id": c.id, "content": str(r)} for c, r in results]

    async def complete(self, system, history, tools, max_tokens=800):
        self.calls += 1
        r = self.script.pop(0) if self.script else LLMReply(text="ok")
        r.native = {"role": "assistant", "content": r.text or ""}
        return r


def call(name: str, **args: Any) -> LLMReply:
    return LLMReply(text=None, tool_calls=[ToolCall(f"c_{name}", name, args)])


def in_days(n: int) -> str:
    return (datetime.now(IST) + timedelta(days=n)).date().isoformat()


async def show_status(conn, show_id) -> dict[str, Any]:
    cur = await conn.execute(
        "select status, deal_active from public.shows where id = %s", (show_id,)
    )
    return await cur.fetchone()


async def create_draft_via_agent(conn, artist) -> tuple[str, dict[str, Any]]:
    llm = FakeLLM(
        [
            call(
                "create_show",
                date=in_days(3),
                time="18:00",
                venue_name="Mazhavil hall",
                seats=50,
                price=400,
            ),
            LLMReply(text="Draft ready. Publish it?"),
        ]
    )
    res = await run_turn(
        conn, artist, "Saturday 6 pm Mazhavil, 50 seats, 400", lang="en", provider=llm
    )
    show = next(c["show"] for c in res.cards if c["type"] == "show")
    approval = next(c["action"] for c in res.cards if c["type"] == "approval")
    return str(show["id"]), approval


async def test_create_show_makes_a_draft_and_waits_for_approval(conn, artist):
    show_id, approval = await create_draft_via_agent(conn, artist)
    assert (await show_status(conn, show_id))["status"] == "draft"
    assert approval["status"] == "waiting" and approval["tool"] == "publish_show"
    assert "Mazhavil Kalari Hall" in approval["summary"]


async def test_spoken_yes_publishes_and_is_recorded(conn, artist):
    show_id, approval = await create_draft_via_agent(conn, artist)
    llm = FakeLLM([LLMReply(text="Published!")])
    res = await run_turn(conn, artist, "haan", lang="en", provider=llm)
    assert (await show_status(conn, show_id))["status"] == "published"
    cur = await conn.execute(
        "select status, decided_at, decided_by from public.pending_actions where id = %s",
        (approval["id"],),
    )
    row = await cur.fetchone()
    assert (
        row["status"] == "executed"
        and row["decided_at"] is not None
        and str(row["decided_by"]) == RAJAN
    )
    cur = await conn.execute(
        "select count(*) as n from public.audit_log where action = 'approval.decide' and data->>'pending_action_id' = %s",
        (str(approval["id"]),),
    )
    assert (await cur.fetchone())["n"] == 1
    # Learned the habit for next time.
    cur = await conn.execute(
        "select value from public.agent_memory where artist_id = %s and key = 'usual_show'",
        (artist["artist_id"],),
    )
    assert (await cur.fetchone())["value"]["start"] == "18:00"
    assert res.reply == "Published!"


async def test_spoken_no_keeps_the_draft(conn, artist):
    show_id, _ = await create_draft_via_agent(conn, artist)
    await run_turn(
        conn, artist, "വേണ്ട", lang="en", provider=FakeLLM([LLMReply(text="Okay, kept as draft.")])
    )
    assert (await show_status(conn, show_id))["status"] == "draft"


async def test_approval_tools_never_act_on_their_own(conn, artist):
    show_id = "40000000-0000-0000-0000-000000000001"  # tonight's published show
    llm = FakeLLM(
        [call("offer_discount", show_id=show_id, deal_price=300), LLMReply(text="Shall I?")]
    )
    res = await run_turn(conn, artist, "offer the empty seats at 300", lang="en", provider=llm)
    assert (await show_status(conn, show_id))["deal_active"] is False
    assert any(c["type"] == "approval" and c["action"]["status"] == "waiting" for c in res.cards)
    # Tapping Yes applies it.
    action = next(c["action"] for c in res.cards if c["type"] == "approval")
    out = await actions.decide(
        conn, artist=artist, action_id=action["id"], approve=True, lang="en", via="tap"
    )
    assert out["status"] == "executed"
    assert (await show_status(conn, show_id))["deal_active"] is True


async def test_decide_is_idempotent(conn, artist):
    _, approval = await create_draft_via_agent(conn, artist)
    first = await actions.decide(
        conn, artist=artist, action_id=approval["id"], approve=True, lang="en", via="tap"
    )
    again = await actions.decide(
        conn, artist=artist, action_id=approval["id"], approve=False, lang="en", via="tap"
    )
    assert first["status"] == again["status"] == "executed"


async def test_otp_required_actions_cannot_be_approved_by_yes_alone(conn, artist):
    p = await actions.propose(
        conn, artist=artist, session_id=None, tool="publish_show", args={"show_id": "x"},
        summary="Sign the contract", rows=[], lang="en", requires_otp=True,
    )  # fmt: skip
    with pytest.raises(AppError) as e:
        await actions.decide(
            conn, artist=artist, action_id=p["id"], approve=True, lang="en", via="voice"
        )
    assert e.value.code == "otp_required"


async def test_tool_errors_come_back_as_data(conn, artist):
    llm = FakeLLM(
        [call("create_show", date="not-a-date", time="99:99"), LLMReply(text="Which day?")]
    )
    res = await run_turn(conn, artist, "make a show", lang="en", provider=llm)
    assert res.reply == "Which day?" and not any(c["type"] == "show" for c in res.cards)


async def test_judge_approves_free_form_yes(conn, artist):
    """'go for it boss' isn't in the word list; the judge's APPROVE still publishes."""
    show_id, _ = await create_draft_via_agent(conn, artist)
    llm = FakeLLM([LLMReply(text="APPROVE"), LLMReply(text="Published!")])
    res = await run_turn(conn, artist, "go for it boss", lang="en", provider=llm)
    assert (await show_status(conn, show_id))["status"] == "published"
    assert not res.pending
    cur = await conn.execute(
        "select data->>'said' as said from public.audit_log where action = 'approval.decide' order by created_at desc limit 1"
    )
    assert (await cur.fetchone())["said"] == "go for it boss"


async def test_judge_other_leaves_the_approval_waiting(conn, artist):
    show_id, _ = await create_draft_via_agent(conn, artist)
    llm = FakeLLM([LLMReply(text="OTHER"), LLMReply(text="What price would you like?")])
    res = await run_turn(conn, artist, "change the price", lang="en", provider=llm)
    assert (await show_status(conn, show_id))["status"] == "draft"
    assert res.pending


async def test_publish_already_live_show_is_not_an_error(conn, artist):
    show_id, approval = await create_draft_via_agent(conn, artist)
    await run_turn(conn, artist, "haan", lang="en", provider=FakeLLM([LLMReply(text="Done")]))
    llm = FakeLLM([call("publish_show", show_id=show_id), LLMReply(text="It is already live.")])
    res = await run_turn(conn, artist, "publish it again", lang="en", provider=llm)
    assert res.reply == "It is already live."


async def test_any_catalogue_art_form_by_name(conn, artist):
    from app.agent.tools import Ctx, resolve_art_form

    ctx = Ctx(conn=conn, artist=artist, lang="en", session_id=None, provider=FakeLLM([]))
    assert await resolve_art_form(ctx, "Theyyam") == "theyyam"
    assert await resolve_art_form(ctx, "theyam") == "theyyam"  # close spelling
    assert await resolve_art_form(ctx, "kathakali") == "kathakali"
    assert await resolve_art_form(ctx, "not an art form at all") is None

    llm = FakeLLM(
        [
            call("create_show", date=in_days(4), time="19:15", venue_name="Mazhavil hall",
                 seats=40, price=300, art_form="Theyyam", duration_min=150),
            LLMReply(text="Draft ready."),
        ]
    )  # fmt: skip
    res = await run_turn(conn, artist, "Theyyam show", lang="en", provider=llm)
    show = next(c["show"] for c in res.cards if c["type"] == "show")
    assert show["art_form"] == "theyyam" and show["duration_min"] == 150


async def test_an_approval_cannot_be_decided_in_the_turn_that_created_it(conn, artist):
    """§6.4: the yes must follow the artist seeing/hearing the summary."""
    llm = FakeLLM(
        [
            call(
                "create_show",
                date=in_days(3),
                time="18:00",
                venue_name="Mazhavil hall",
                seats=50,
                price=400,
            ),
            call("decide_pending_action", approve=True),
            LLMReply(text="Draft ready. Publish it?"),
        ]
    )
    res = await run_turn(conn, artist, "Saturday show, publish it", lang="en", provider=llm)
    show = next(c["show"] for c in res.cards if c["type"] == "show")
    assert (await show_status(conn, show["id"]))["status"] == "draft"
    assert res.pending and res.pending[0]["status"] == "waiting"
