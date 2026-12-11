from typing import Any

from fastapi import APIRouter
from pydantic import BaseModel, Field

from app.core.config import get_settings
from app.core.errors import AppError
from app.core.security import (
    DEMO_CODE,
    Conn,
    Profile,
    create_token,
    hash_code,
    normalise_phone,
)
from app.services.languages import LANGUAGE_CODES

router = APIRouter(tags=["auth"])

MAX_REQUESTS_PER_10_MIN = 5
MAX_ATTEMPTS = 5


class OtpRequest(BaseModel):
    phone: str = Field(min_length=1, max_length=20)


class OtpVerify(BaseModel):
    phone: str = Field(min_length=1, max_length=20)
    code: str = Field(min_length=4, max_length=8)


class ProfilePatch(BaseModel):
    name: str | None = Field(default=None, max_length=80)
    language: str | None = None
    lat: float | None = Field(default=None, ge=-90, le=90)
    lng: float | None = Field(default=None, ge=-180, le=180)


def profile_out(p: dict[str, Any]) -> dict[str, Any]:
    return {
        "id": p["id"],
        "phone": p["phone"],
        "name": p["name"],
        "role": p["role"],
        "language": p["language"],
        "artist_id": p.get("artist_id"),
        "guide_id": p.get("guide_id"),
        "is_demo": p.get("is_demo", False),
    }


@router.post("/auth/otp/request")
async def request_otp(body: OtpRequest, conn: Conn) -> dict[str, Any]:
    s = get_settings()
    phone = normalise_phone(body.phone)
    if not s.demo_otp:
        # Real SMS needs a provider (e.g. MSG91/Twilio) — out of scope for the prototype.
        raise AppError(501, "sms_not_configured", "SMS sign-in is not set up yet.")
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


@router.post("/auth/otp/verify")
async def verify_otp(body: OtpVerify, conn: Conn) -> dict[str, Any]:
    phone = normalise_phone(body.phone)
    async with conn.transaction():
        cur = await conn.execute(
            "select * from public.otp_challenges where phone = %s and consumed_at is null "
            "and expires_at > now() order by created_at desc limit 1 for update",
            (phone,),
        )
        ch = await cur.fetchone()
        if not ch:
            raise AppError(400, "code_expired", "That code has expired. Ask for a new one.")
        if ch["attempts"] >= MAX_ATTEMPTS:
            raise AppError(429, "too_many_attempts", "Too many tries. Wait a few minutes.")
        if ch["code_hash"] != hash_code(phone, body.code.strip()):
            await conn.execute(
                "update public.otp_challenges set attempts = attempts + 1 where id = %s",
                (ch["id"],),
            )
            raise AppError(400, "wrong_code", "That code is not right. Try again.")
        await conn.execute(
            "update public.otp_challenges set consumed_at = now() where id = %s", (ch["id"],)
        )
        cur = await conn.execute(
            """insert into public.profiles (phone) values (%s)
               on conflict (phone) do update set updated_at = now()
               returning id, (xmax = 0) as is_new""",
            (phone,),
        )
        row = await cur.fetchone()
    cur = await conn.execute(
        """select p.*, a.id as artist_id, g.id as guide_id from public.profiles p
           left join public.artists a on a.profile_id = p.id
           left join public.guides g on g.profile_id = p.id where p.id = %s""",
        (row["id"],),
    )
    profile = await cur.fetchone()
    return {
        "token": create_token(profile["id"], profile["role"]),
        "is_new": row["is_new"],
        "profile": profile_out(profile),
        "test_mode": True,
    }


@router.get("/me")
async def me(profile: Profile) -> dict[str, Any]:
    return profile_out(profile)


@router.patch("/me")
async def update_me(body: ProfilePatch, profile: Profile, conn: Conn) -> dict[str, Any]:
    if body.language is not None and body.language not in LANGUAGE_CODES:
        raise AppError(400, "invalid_language", "That language is not supported yet.")
    if (body.lat is None) != (body.lng is None):
        raise AppError(400, "invalid_location", "Send both lat and lng.")
    await conn.execute(
        """update public.profiles set
             name = coalesce(%(name)s, name),
             language = coalesce(%(language)s, language),
             home_location = case when %(lat)s::float is null then home_location
                                  else public.geo_point(%(lat)s, %(lng)s) end
           where id = %(id)s""",
        {**body.model_dump(), "id": profile["id"]},
    )
    return profile_out({**profile, **body.model_dump(exclude_none=True, exclude={"lat", "lng"})})
