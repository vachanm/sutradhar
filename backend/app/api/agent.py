"""Talk to Sutradhar: text or voice in, spoken reply + cards out."""

import asyncio
import json
import logging
from typing import Any, Literal
from uuid import UUID

from fastapi import APIRouter, Form, UploadFile
from pydantic import BaseModel, Field

from app.agent import actions
from app.agent.llm import ToolSpec, get_provider
from app.agent.loop import TurnResult, run_turn
from app.api.voice import read_upload
from app.core.errors import AppError
from app.core.security import Artist, Conn, Profile
from app.services.languages import LANGUAGE_CODES
from app.voice import audio, stt, tts
from app.voice.langdetect import reply_language

router = APIRouter(prefix="/agent", tags=["agent"])
log = logging.getLogger(__name__)


def _lang(requested: str | None, profile: dict[str, Any]) -> str:
    for cand in (requested, profile.get("language")):
        if cand in LANGUAGE_CODES:
            return cand
    return "en"


async def _session_lang(conn: Conn, artist: dict[str, Any], session_id: UUID | None) -> str | None:
    """Language of the conversation still going on (last 30 minutes), if any."""
    cur = await conn.execute(
        """select language from public.agent_sessions
           where artist_id = %(a)s and (%(sid)s::uuid is null or id = %(sid)s)
             and last_active_at > now() - interval '30 minutes'
           order by last_active_at desc limit 1""",
        {"a": artist["artist_id"], "sid": session_id},
    )
    row = await cur.fetchone()
    return row["language"] if row else None


async def _keyterms(conn: Conn, artist: dict[str, Any]) -> list[str]:
    """Proper nouns the recogniser should expect: venues, troupe, art forms."""
    cur = await conn.execute(
        """select v.name from public.venues v, public.artists a
           where a.id = %s and extensions.st_dwithin(v.location, a.home_location, 100000)
           limit 25""",
        (artist["artist_id"],),
    )
    names = [r["name"] for r in await cur.fetchall()]
    cur = await conn.execute(
        "select troupe_name, art_forms from public.artists where id = %s", (artist["artist_id"],)
    )
    a = await cur.fetchone()
    return [a["troupe_name"], *[f.replace("-", " ") for f in a["art_forms"]], *names]


async def _respond(result: TurnResult, transcript: dict[str, Any] | None = None) -> dict[str, Any]:
    try:
        audio_url = tts.audio_url(await tts.speak(result.reply, result.language))
    except AppError:
        audio_url = None  # text still shows; never fail the turn on TTS
    return json.loads(
        json.dumps(
            {
                "session_id": result.session_id,
                "transcript": transcript,
                "reply": {
                    "text": result.reply,
                    "language": result.language,
                    "audio_url": audio_url,
                },
                "cards": result.cards,
                "pending": result.pending,
            },
            default=str,
        )
    )


class TurnIn(BaseModel):
    text: str = Field(min_length=1, max_length=1000)
    language: str | None = None
    session_id: UUID | None = None


@router.post("/turn")
async def turn(body: TurnIn, artist: Artist, conn: Conn) -> dict[str, Any]:
    lang = reply_language(
        body.text,
        detected=None,
        current=await _session_lang(conn, artist, body.session_id),
        fallback=_lang(body.language, artist),
        spoken=False,
    )
    result = await run_turn(conn, artist, body.text, lang=lang, session_id=body.session_id)
    return await _respond(result)


@router.post("/voice")
async def voice(
    artist: Artist,
    conn: Conn,
    file: UploadFile,
    language: str = Form(default=""),
    session_id: str = Form(default=""),
) -> dict[str, Any]:
    ui_lang = _lang(language or None, artist)
    sid = UUID(session_id) if session_id else None
    data, suffix = await read_upload(file)
    wav, keyterms = await asyncio.gather(audio.to_wav16k(data, suffix), _keyterms(conn, artist))
    t = await stt.transcribe(wav, keyterms)
    if not t.original:
        raise AppError(400, "no_speech", "I didn't hear anything. Try again.")
    # Reply in the language they spoke, not the app's display language.
    lang = reply_language(
        t.original,
        detected=t.language,
        current=await _session_lang(conn, artist, sid),
        fallback=ui_lang,
        spoken=True,
    )
    result = await run_turn(conn, artist, t.original, english=t.english, lang=lang, session_id=sid)
    return await _respond(
        result, {"original": t.original, "english": t.english, "language": t.language}
    )


@router.get("/actions")
async def waiting_actions(
    artist: Artist, conn: Conn, language: str | None = None
) -> list[dict[str, Any]]:
    return json.loads(
        json.dumps(
            await actions.list_waiting(conn, artist["artist_id"], _lang(language, artist)),
            default=str,
        )
    )


class DecideIn(BaseModel):
    approve: bool
    language: str | None = None
    otp: str | None = Field(default=None, min_length=4, max_length=8)


@router.post("/actions/{action_id}/decide")
async def decide(action_id: UUID, body: DecideIn, artist: Artist, conn: Conn) -> dict[str, Any]:
    """Tap Yes / No on an approval card."""
    out = await actions.decide(
        conn,
        artist=artist,
        action_id=action_id,
        approve=body.approve,
        lang=_lang(body.language, artist),
        via="tap",
        otp_code=body.otp,
    )
    return json.loads(json.dumps(out, default=str))


@router.post("/actions/{action_id}/otp")
async def action_otp(action_id: UUID, artist: Artist, conn: Conn) -> dict[str, Any]:
    """Send the one-time code for an approval that needs it (TEST MODE: shown on screen)."""
    from app.services import otp

    cur = await conn.execute(
        "select requires_otp, status from public.pending_actions where id = %s and artist_id = %s",
        (action_id, artist["artist_id"]),
    )
    r = await cur.fetchone()
    if not r or r["status"] != "waiting" or not r["requires_otp"]:
        raise AppError(409, "no_code_needed", "This approval does not need a code.")
    return await otp.issue(conn, artist["phone"])


@router.get("/session")
async def latest_session(artist: Artist, conn: Conn) -> dict[str, Any]:
    """Recent conversation for the agent screen (last 30 minutes)."""
    cur = await conn.execute(
        """select m.role, m.text, m.original_language_text, m.tool_calls, m.created_at,
                  s.id as session_id
           from public.agent_sessions s join public.agent_messages m on m.session_id = s.id
           where s.artist_id = %s and s.last_active_at > now() - interval '30 minutes'
           order by m.created_at""",
        (artist["artist_id"],),
    )
    rows = await cur.fetchall()
    return json.loads(
        json.dumps(
            {
                "session_id": rows[-1]["session_id"] if rows else None,
                "messages": [
                    {
                        "role": r["role"],
                        "text": r["original_language_text"] or r["text"],
                        "cards": (r["tool_calls"] or {}).get("cards", []),
                        "at": r["created_at"],
                    }
                    for r in rows
                ],
            },
            default=str,
        )
    )


# --- voice-filled forms --------------------------------------------------------------

FORMS: dict[str, dict[str, Any]] = {
    "show": {
        "art_form": {"type": "string", "description": "art form slug if said"},
        "title": {"type": "string"},
        "date": {"type": "string", "description": "YYYY-MM-DD"},
        "time": {"type": "string", "description": "HH:MM 24h"},
        "duration_min": {"type": "integer"},
        "venue_name": {"type": "string"},
        "seats": {"type": "integer"},
        "price": {"type": "integer", "description": "ticket price in rupees"},
        "description": {"type": "string"},
    },
    "request": {
        "event_type": {"type": "string", "description": "e.g. annual day, wedding"},
        "organisation": {"type": "string"},
        "art_form": {"type": "string", "description": "art form name if said"},
        "date": {"type": "string", "description": "YYYY-MM-DD"},
        "time": {"type": "string", "description": "HH:MM 24h"},
        "duration_min": {"type": "integer"},
        "audience_size": {"type": "integer"},
        "budget": {"type": "integer", "description": "rupees"},
        "location_text": {"type": "string", "description": "place or venue"},
        "notes": {"type": "string"},
    },
    "artist": {
        "name": {"type": "string", "description": "the speaker's own name"},
        "troupe_name": {"type": "string"},
        "art_forms": {"type": "array", "items": {"type": "string"}},
        "troupe_size": {"type": "integer"},
        "home_place": {"type": "string", "description": "town or village"},
        "travel_radius_km": {"type": "integer"},
        "usual_fee": {"type": "integer", "description": "rupees for a private show"},
        "languages": {
            "type": "array",
            "items": {"type": "string"},
            "description": "language names",
        },
    },
}


class ExtractIn(BaseModel):
    form: Literal["show", "artist", "request"]
    text: str = Field(min_length=1, max_length=1500)
    english: str | None = None
    field: str | None = None  # when answering one onboarding question


async def _extract(form: str, text: str, english: str | None, field: str | None) -> dict[str, Any]:
    from datetime import datetime, timedelta

    from app.agent.fmt import IST

    props = FORMS[form]
    if field and field in props:
        props = {field: props[field]}
    now = datetime.now(IST)
    days = "; ".join(
        f"{(now + timedelta(days=i)):%A} = {(now + timedelta(days=i)).date()}" for i in range(8)
    )
    provider = get_provider()
    spec = ToolSpec(
        "fill_form",
        "Fill the form with what the speaker said.",
        {"type": "object", "properties": props},
    )
    said = (
        text if not english or english.lower() == text.lower() else f"{text}\n(English: {english})"
    )
    reply = await provider.complete(
        f"Extract form fields from what an Indian folk artist said (they may mix languages). "
        "Call fill_form once with only the fields they clearly stated; never guess. "
        f"Today is {now.date()} ({days}).",
        provider.user_message(said),
        [spec],
        max_tokens=400,
    )
    call = next((c for c in reply.tool_calls if c.name == "fill_form"), None)
    fields = {
        k: v
        for k, v in (call.arguments if call else {}).items()
        if k in props and v not in (None, "", [])
    }
    return fields


@router.post("/extract")
async def extract(body: ExtractIn, profile: Profile) -> dict[str, Any]:
    return {"fields": await _extract(body.form, body.text, body.english, body.field)}


@router.post("/extract-voice")
async def extract_voice(
    profile: Profile,
    file: UploadFile,
    form: Literal["show", "artist", "request"] = Form(...),
    field: str = Form(default=""),
) -> dict[str, Any]:
    data, suffix = await read_upload(file)
    t = await stt.transcribe(await audio.to_wav16k(data, suffix))
    if not t.original:
        raise AppError(400, "no_speech", "I didn't hear anything. Try again.")
    return {
        "transcript": {"original": t.original, "english": t.english, "language": t.language},
        "fields": await _extract(form, t.original, t.english, field or None),
    }
