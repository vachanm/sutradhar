from typing import Any

from fastapi import APIRouter
from pydantic import BaseModel, Field

from app.core.errors import AppError
from app.core.security import Conn, Profile, create_token, normalise_phone
from app.services import otp
from app.services.languages import LANGUAGE_CODES

router = APIRouter(tags=["auth"])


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
    return await otp.issue(conn, normalise_phone(body.phone))


@router.post("/auth/otp/verify")
async def verify_otp(body: OtpVerify, conn: Conn) -> dict[str, Any]:
    phone = normalise_phone(body.phone)
    await otp.check(conn, phone, body.code)
    async with conn.transaction():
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
