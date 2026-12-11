"""Phone numbers, session tokens and the current-user dependencies."""

import hashlib
import hmac
import re
from datetime import UTC, datetime, timedelta
from typing import Annotated, Any
from uuid import UUID

import jwt
from fastapi import Depends, Header
from psycopg import AsyncConnection

from app.core.config import get_settings
from app.core.db import get_conn
from app.core.errors import AppError

ISSUER = "sutradhar"
DEMO_CODE = "123456"


def normalise_phone(raw: str) -> str:
    """Indian mobile numbers to E.164 (+91XXXXXXXXXX). Raises AppError if invalid."""
    digits = re.sub(r"[^\d+]", "", raw or "")
    if digits.startswith("+91"):
        digits = digits[3:]
    elif digits.startswith("91") and len(digits) == 12:
        digits = digits[2:]
    elif digits.startswith("0") and len(digits) == 11:
        digits = digits[1:]
    if not re.fullmatch(r"[6-9]\d{9}", digits):
        raise AppError(400, "invalid_phone", "Enter a 10-digit mobile number.")
    return f"+91{digits}"


def hash_code(phone: str, code: str) -> str:
    secret = get_settings().app_jwt_secret.encode()
    return hmac.new(secret, f"{phone}:{code}".encode(), hashlib.sha256).hexdigest()


def create_token(profile_id: UUID | str, role: str, now: datetime | None = None) -> str:
    s = get_settings()
    if not s.app_jwt_secret:
        raise RuntimeError("APP_JWT_SECRET is not set in backend/.env")
    now = now or datetime.now(UTC)
    payload = {
        "sub": str(profile_id),
        "role": role,
        "iss": ISSUER,
        "iat": int(now.timestamp()),
        "exp": int((now + timedelta(days=s.token_days)).timestamp()),
    }
    return jwt.encode(payload, s.app_jwt_secret, algorithm="HS256")


def decode_token(token: str) -> dict[str, Any]:
    try:
        return jwt.decode(token, get_settings().app_jwt_secret, algorithms=["HS256"], issuer=ISSUER)
    except jwt.ExpiredSignatureError as e:
        raise AppError(401, "session_expired", "Please sign in again.") from e
    except jwt.PyJWTError as e:
        raise AppError(401, "not_signed_in", "Please sign in.") from e


def _bearer(authorization: str | None) -> str | None:
    if not authorization or not authorization.lower().startswith("bearer "):
        return None
    return authorization[7:].strip() or None


Conn = Annotated[AsyncConnection, Depends(get_conn)]


async def optional_profile(
    conn: Conn, authorization: Annotated[str | None, Header()] = None
) -> dict[str, Any] | None:
    token = _bearer(authorization)
    if not token:
        return None
    claims = decode_token(token)
    cur = await conn.execute(
        """select p.*, a.id as artist_id, g.id as guide_id
           from public.profiles p
           left join public.artists a on a.profile_id = p.id
           left join public.guides g on g.profile_id = p.id
           where p.id = %s""",
        (claims["sub"],),
    )
    row = await cur.fetchone()
    if not row:
        raise AppError(401, "not_signed_in", "Please sign in.")
    return row


async def current_profile(
    profile: Annotated[dict[str, Any] | None, Depends(optional_profile)],
) -> dict[str, Any]:
    if profile is None:
        raise AppError(401, "not_signed_in", "Please sign in.")
    return profile


async def current_artist(
    profile: Annotated[dict[str, Any], Depends(current_profile)],
) -> dict[str, Any]:
    if not profile.get("artist_id"):
        raise AppError(403, "not_an_artist", "This needs an artist account.")
    return profile


Profile = Annotated[dict[str, Any], Depends(current_profile)]
MaybeProfile = Annotated[dict[str, Any] | None, Depends(optional_profile)]
Artist = Annotated[dict[str, Any], Depends(current_artist)]
