"""The agent loop (CLAUDE.md §6.2):
voice/text → understand → plan → tools → approval gate → reply (+cards) → memory."""

import json
import logging
from dataclasses import dataclass, field
from typing import Any, Literal
from uuid import UUID

from psycopg.types.json import Jsonb

from app.agent import actions
from app.agent.llm import LLMReply, Provider, get_provider
from app.agent.prompts import build_system
from app.agent.tools import Ctx, run_tool, specs
from app.agent.yesno import classify
from app.core.security import Conn

log = logging.getLogger(__name__)

MAX_STEPS = 5
SESSION_IDLE_MIN = 30
MAX_HISTORY = 80

OKAY = {
    "en": "Okay.", "hi": "ठीक है।", "bn": "ঠিক আছে।", "mr": "ठीक आहे.", "ta": "சரி.", "te": "సరే.",
    "kn": "ಸರಿ.", "ml": "ശരി.", "gu": "ઠીક છે.", "pa": "ਠੀਕ ਹੈ।", "or": "ଠିକ୍ ଅଛି।",
}  # fmt: skip


JUDGE = """An Indian folk artist is talking to their booking assistant. An approval is waiting:
"{summary}"
Decide what the artist's words mean for THIS approval. They may mix languages.
- APPROVE: they clearly agree, in any words ("yes", "go ahead", "you can", "publish it", "do it", "haa madbidi", "kar do", "ಹಾ ಮಾಡಿ", "ചെയ്തോളൂ").
- REJECT: they clearly refuse or want to stop ("no", "not now", "don't", "wait", "ಬೇಡ").
- OTHER: anything else: a question, asking to change something (price, date, seats), unclear, or unrelated.
Answer with exactly one word: APPROVE, REJECT or OTHER."""


async def judge_approval(
    provider: Provider, summary: str, text: str, english: str | None
) -> Literal["yes", "no"] | None:
    """LLM fallback when the word list can't tell. Unsure → None (normal agent turn)."""
    said = (
        text if not english or english.lower() == text.lower() else f"{text} (English: {english})"
    )
    try:
        reply = await provider.complete(
            JUDGE.format(summary=summary),
            provider.user_message(f"The artist said: {said}"),
            [],
            max_tokens=10,
        )
    except Exception:  # noqa: BLE001 - never block the turn on the judge
        log.warning("approval judge failed", exc_info=True)
        return None
    word = (reply.text or "").strip().upper()
    if word.startswith("APPROVE"):
        return "yes"
    if word.startswith("REJECT"):
        return "no"
    return None


@dataclass
class TurnResult:
    session_id: UUID
    reply: str
    language: str
    cards: list[dict[str, Any]] = field(default_factory=list)
    pending: list[dict[str, Any]] = field(default_factory=list)


async def _session(
    conn: Conn, artist: dict[str, Any], lang: str, provider: Provider, session_id: UUID | None
) -> dict[str, Any]:
    """Reuse a recent session on the same provider; otherwise start a fresh one."""
    cur = await conn.execute(
        """select * from public.agent_sessions
           where artist_id = %(a)s and (%(sid)s::uuid is null or id = %(sid)s)
             and last_active_at > now() - make_interval(mins => %(idle)s)
             and state->>'provider' = %(p)s
           order by last_active_at desc limit 1""",
        {"a": artist["artist_id"], "sid": session_id, "idle": SESSION_IDLE_MIN, "p": provider.name},
    )
    row = await cur.fetchone()
    if row and len((row["state"] or {}).get("messages", [])) < MAX_HISTORY:
        return row
    cur = await conn.execute(
        """insert into public.agent_sessions (artist_id, profile_id, state, language)
           values (%s, %s, %s, %s) returning *""",
        (
            artist["artist_id"],
            artist["id"],
            Jsonb({"provider": provider.name, "messages": []}),
            lang,
        ),
    )
    return await cur.fetchone()


async def run_turn(
    conn: Conn,
    artist: dict[str, Any],
    text: str,
    *,
    english: str | None = None,
    lang: str = "en",
    session_id: UUID | None = None,
    provider: Provider | None = None,
) -> TurnResult:
    provider = provider or get_provider()
    session = await _session(conn, artist, lang, provider, session_id)
    history: list[dict[str, Any]] = list((session["state"] or {}).get("messages", []))
    ctx = Ctx(conn=conn, artist=artist, lang=lang, session_id=session["id"], provider=provider)

    said = text.strip()
    if english and english.strip().lower() != said.lower():
        said = f"{said}\n(English: {english.strip()})"
    history += provider.user_message(said)
    system = await build_system(ctx)

    reply: LLMReply | None = None
    waiting = await actions.latest_waiting(conn, artist["artist_id"])
    yn = classify(text) or classify(english)
    if waiting and not yn:
        yn = await judge_approval(provider, waiting["summary"], text, english)
    if waiting and yn == "yes" and waiting.get("requires_otp"):
        # Legal commitments: a spoken yes is not enough; the code must be typed on screen.
        ctx.cards.append({"type": "approval", "action": actions.action_out(waiting, lang)})
        history += provider.user_message(
            f"[The artist said YES to: {waiting['summary']} It is a contract, so it also needs the "
            "6-digit code. Tell them in one short sentence to tap Yes on the card and type the code.]"
        )
        reply = await provider.complete(system, history, [], max_tokens=200)
        history.append(reply.native)
    elif waiting and yn:
        # Money/legal decisions don't depend on the LLM understanding "haan".
        out = await actions.decide(
            conn,
            artist=artist,
            action_id=waiting["id"],
            approve=yn == "yes",
            lang=lang,
            via="voice",
            said=text,
        )
        ctx.cards.append({"type": "approval", "action": out})
        result = json.dumps(out["result"], ensure_ascii=False, default=str)
        note = (
            f"[The artist said {yn.upper()} to: {waiting['summary']} "
            f"Outcome: {out['status']} {result}. "
            "Tell them the outcome in one short sentence.]"
        )
        history += provider.user_message(note)
        reply = await provider.complete(system, history, [], max_tokens=200)
        history.append(reply.native)
    else:
        tools = specs()
        for _ in range(MAX_STEPS):
            reply = await provider.complete(system, history, tools)
            history.append(reply.native)
            if not reply.tool_calls:
                break
            results = [(c, await run_tool(ctx, c.name, c.arguments)) for c in reply.tool_calls[:4]]
            history += provider.tool_results(results)
            system = await build_system(ctx)  # shows/approvals may have changed
    text_out = (reply.text if reply else None) or OKAY.get(lang, OKAY["en"])

    await conn.execute(
        """update public.agent_sessions set state = %s, last_active_at = now(), language = %s
           where id = %s""",
        (Jsonb({"provider": provider.name, "messages": history}), lang, session["id"]),
    )
    await conn.execute(
        """insert into public.agent_messages
             (session_id, role, text, original_language_text, language)
           values (%s, 'user', %s, %s, %s)""",
        (session["id"], english or text, text, lang),
    )
    await conn.execute(
        """insert into public.agent_messages (session_id, role, text, language, tool_calls)
           values (%s, 'assistant', %s, %s, %s)""",
        (
            session["id"],
            text_out,
            lang,
            Jsonb(json.loads(json.dumps({"cards": ctx.cards}, default=str))),
        ),
    )
    return TurnResult(
        session_id=session["id"],
        reply=text_out,
        language=lang,
        cards=ctx.cards,
        pending=await actions.list_waiting(conn, artist["artist_id"], lang),
    )
