"""One-time codes (TEST MODE: no SMS; the demo code is accepted). Used for sign-in and for
signing contracts (CLAUDE.md §6.4: contracts need Yes + OTP)."""

from typing import Any

from app.core.config import get_settings
from app.core.errors import AppError
from app.core.security import DEMO_CODE, Conn, hash_code

MAX_REQUESTS_PER_10_MIN = 5
MAX_ATTEMPTS = 5


async def issue(conn: Conn, phone: str) -> dict[str, Any]:
    if not get_settings().demo_otp:
        # Real SMS needs a provider (e.g. MSG91/Twilio) — out of scope for the prototype.
        raise AppError(501, "sms_not_configured", "SMS codes are not set up yet.")
    cur = await conn.execute(
        "select count(*) as n from public.otp_challenges "
        "where phone = %s and created_at > now() - interval '10 minutes'",
        (phone,),
    )
    if (await cur.fetchone())["n"] >= MAX_REQUESTS_PER_10_MIN:
        raise AppError(429, "too_many_requests", "Too many tries. Wait a few minutes.")
    await conn.execute(
        "insert into public.otp_challenges (phone, code_hash, expires_at) "
        "values (%s, %s, now() + interval '10 minutes')",
        (phone, hash_code(phone, DEMO_CODE)),
    )
    return {"sent": True, "phone": phone, "test_mode": True, "demo_code": DEMO_CODE}


async def check(conn: Conn, phone: str, code: str) -> None:
    """Consume the latest live code for this phone, or raise a friendly error.
    A wrong guess is counted before the error is raised (so the limit really applies)."""
    error: AppError | None = None
    async with conn.transaction():
        cur = await conn.execute(
            "select * from public.otp_challenges where phone = %s and consumed_at is null "
            "and expires_at > now() order by created_at desc limit 1 for update",
            (phone,),
        )
        ch = await cur.fetchone()
        if not ch:
            error = AppError(400, "code_expired", "That code has expired. Ask for a new one.")
        elif ch["attempts"] >= MAX_ATTEMPTS:
            error = AppError(429, "too_many_attempts", "Too many tries. Wait a few minutes.")
        elif ch["code_hash"] != hash_code(phone, code.strip()):
            await conn.execute(
                "update public.otp_challenges set attempts = attempts + 1 where id = %s",
                (ch["id"],),
            )
            error = AppError(400, "wrong_code", "That code is not right. Try again.")
        else:
            await conn.execute(
                "update public.otp_challenges set consumed_at = now() where id = %s", (ch["id"],)
            )
    if error:
        raise error
