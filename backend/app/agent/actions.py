"""Approval gate (CLAUDE.md §6.4).

Write tools never act directly: they *propose* a pending action with a plain
summary. Only an explicit decision (tap Yes, or a spoken yes) executes it, and
the decision is stored with a timestamp and audit-logged.
"""

import logging
from datetime import UTC, datetime
from typing import Any
from uuid import UUID

from psycopg.types.json import Jsonb

from app.core.errors import AppError, not_found
from app.core.security import Conn
from app.voice.translate import translate

log = logging.getLogger(__name__)

EXPIRY_HOURS = 24


def action_out(r: dict[str, Any], lang: str) -> dict[str, Any]:
    return {
        "id": r["id"],
        "tool": r["tool"],
        "status": r["status"],
        "summary": (r.get("summary_translations") or {}).get(lang) or r["summary"],
        "summary_en": r["summary"],
        "rows": (r["args"] or {}).get("_rows", []),
        "amount": (r["args"] or {}).get("_amount"),
        "requires_otp": r["requires_otp"],
        "created_at": r["created_at"],
        "decided_at": r.get("decided_at"),
        "result": r.get("result"),
        "show_id": (r["args"] or {}).get("show_id"),
    }


async def propose(
    conn: Conn,
    *,
    artist: dict[str, Any],
    session_id: UUID | None,
    tool: str,
    args: dict[str, Any],
    summary: str,
    rows: list[dict[str, str]],
    lang: str,
    amount: int | None = None,
    requires_otp: bool = False,
    supersede_key: str | None = None,
) -> dict[str, Any]:
    """Create a waiting approval. Older waiting ones for the same thing are expired."""
    translations: dict[str, str] = {}
    if lang != "en":
        try:
            translations[lang] = await translate(summary, lang)
        except AppError:
            log.warning("summary translation failed; showing English")
    if supersede_key:
        await conn.execute(
            """update public.pending_actions set status = 'expired'
               where artist_id = %s and status = 'waiting' and args->>'_key' = %s""",
            (artist["artist_id"], supersede_key),
        )
    stored = {**args, "_rows": rows, "_amount": amount, "_key": supersede_key}
    cur = await conn.execute(
        """insert into public.pending_actions (artist_id, session_id, tool, args, summary,
             summary_translations, requires_otp, expires_at)
           values (%s, %s, %s, %s, %s, %s, %s, now() + make_interval(hours => %s))
           returning *""",
        (
            artist["artist_id"],
            session_id,
            tool,
            Jsonb(stored),
            summary,
            Jsonb(translations),
            requires_otp,
            EXPIRY_HOURS,
        ),
    )
    row = await cur.fetchone()
    await conn.execute(
        "insert into public.audit_log (actor_id, action, data) values (%s, 'approval.propose', %s)",
        (artist["id"], Jsonb({"pending_action_id": str(row["id"]), "tool": tool})),
    )
    return action_out(row, lang)


async def latest_waiting(conn: Conn, artist_id: UUID) -> dict[str, Any] | None:
    cur = await conn.execute(
        """select * from public.pending_actions
           where artist_id = %s and status = 'waiting' and expires_at > now()
           order by created_at desc limit 1""",
        (artist_id,),
    )
    return await cur.fetchone()


async def list_waiting(conn: Conn, artist_id: UUID, lang: str) -> list[dict[str, Any]]:
    cur = await conn.execute(
        """select * from public.pending_actions
           where artist_id = %s and status = 'waiting' and expires_at > now()
           order by created_at desc limit 20""",
        (artist_id,),
    )
    return [action_out(r, lang) for r in await cur.fetchall()]


async def decide(
    conn: Conn,
    *,
    artist: dict[str, Any],
    action_id: UUID,
    approve: bool,
    lang: str,
    via: str,
    said: str | None = None,
    otp_code: str | None = None,
) -> dict[str, Any]:
    """Record the artist's explicit decision, then (if yes) execute. Idempotent.
    Legal commitments (requires_otp) also need the one-time code sent to their phone."""
    from app.agent.executors import EXECUTORS
    from app.services import otp

    if approve and otp_code:
        cur = await conn.execute(
            "select requires_otp from public.pending_actions where id = %s and artist_id = %s",
            (action_id, artist["artist_id"]),
        )
        r = await cur.fetchone()
        if r and r["requires_otp"]:
            await otp.check(conn, artist["phone"], otp_code)  # raises on a wrong/expired code

    async with conn.transaction():
        cur = await conn.execute(
            "select * from public.pending_actions where id = %s and artist_id = %s for update",
            (action_id, artist["artist_id"]),
        )
        row = await cur.fetchone()
        if not row:
            raise not_found("approval")
        if row["status"] != "waiting":
            return action_out(row, lang)
        if row["expires_at"] < datetime.now(UTC):
            await conn.execute(
                "update public.pending_actions set status = 'expired' where id = %s", (action_id,)
            )
            raise AppError(409, "approval_expired", "That request has expired. Ask again.")
        if row["requires_otp"] and approve and not otp_code:
            raise AppError(409, "otp_required", "This needs an OTP after Yes.")
        await conn.execute(
            """update public.pending_actions set status = %s, decided_at = now(), decided_by = %s
               where id = %s""",
            ("approved" if approve else "rejected", artist["id"], action_id),
        )
        await conn.execute(
            "insert into public.audit_log (actor_id, action, data) "
            "values (%s, 'approval.decide', %s)",
            (
                artist["id"],
                Jsonb(
                    {
                        "pending_action_id": str(action_id),
                        "approve": approve,
                        "via": via,
                        **({"said": said} if said else {}),
                        **({"otp_verified": True} if row["requires_otp"] and approve else {}),
                    }
                ),
            ),
        )

    if approve:
        args = {k: v for k, v in (row["args"] or {}).items() if not k.startswith("_")}
        try:
            async with conn.transaction():
                result = await EXECUTORS[row["tool"]](conn, artist, args)
            status = "executed"
        except AppError as e:
            result, status = {"error": e.code, "message": e.message}, "failed"
        except Exception as e:  # never leave an approval half-done without a record
            log.exception("executor failed")
            result, status = {"error": "failed", "message": str(e)[:200]}, "failed"
        await conn.execute(
            "update public.pending_actions set status = %s, result = %s where id = %s",
            (status, Jsonb(_jsonable(result)), action_id),
        )
    cur = await conn.execute("select * from public.pending_actions where id = %s", (action_id,))
    return action_out(await cur.fetchone(), lang)


def _jsonable(v: Any) -> Any:
    import json

    return json.loads(json.dumps(v, default=str))
