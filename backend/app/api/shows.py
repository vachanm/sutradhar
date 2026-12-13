from datetime import UTC, date, datetime, timedelta
from typing import Any, Literal
from uuid import UUID

from fastapi import APIRouter, Query
from pydantic import BaseModel, Field, model_validator

from app.api.shows_sql import shape_show, show_select
from app.core.errors import AppError, not_found
from app.core.security import Artist, Conn

router = APIRouter(tags=["shows"])

When = Literal["tonight", "tomorrow", "weekend", "upcoming"]

WINDOWS = {
    "tonight": ("now() - interval '15 minutes'", "public.ist_at(1, '00:00')"),
    "tomorrow": ("public.ist_at(1, '00:00')", "public.ist_at(2, '00:00')"),
    "weekend": (
        "greatest(now() - interval '15 minutes', "
        "least(public.ist_next_dow(6, '00:00'), public.ist_next_dow(0, '00:00')))",
        "public.ist_next_dow(0, '00:00') + interval '1 day'",
    ),
}


@router.get("/shows")
async def list_shows(
    conn: Conn,
    when: When = "upcoming",
    on: date | None = Query(default=None, description="A specific date (IST)"),
    lat: float | None = Query(default=None, ge=-90, le=90),
    lng: float | None = Query(default=None, ge=-180, le=180),
    radius_km: float | None = Query(default=None, gt=0, le=2000),
    art_form: str | None = None,
    max_price: int | None = Query(default=None, ge=0),
    deals: bool = False,
    family: bool = False,
    story_language: str | None = None,
    q: str | None = Query(default=None, max_length=80),
    sort: Literal["time", "distance"] = "time",
    lang: str = "en",
    limit: int = Query(default=50, ge=1, le=100),
) -> list[dict[str, Any]]:
    has_loc = lat is not None and lng is not None
    where = [
        "s.status = 'published'",
        "not s.hidden_for_review",
        "s.starts_at > now() - interval '15 minutes'",
    ]
    p: dict[str, Any] = {"lat": lat, "lng": lng, "limit": limit}
    if on is not None:
        where.append(
            "s.starts_at >= (%(on)s::date + time '00:00') at time zone 'Asia/Kolkata' "
            "and s.starts_at < (%(on)s::date + 1 + time '00:00') at time zone 'Asia/Kolkata'"
        )
        p["on"] = on
    elif when in WINDOWS:
        lo, hi = WINDOWS[when]
        where.append(f"s.starts_at >= {lo} and s.starts_at < {hi}")
    if has_loc and radius_km:
        where.append(
            "extensions.st_dwithin(v.location, public.geo_point(%(lat)s, %(lng)s), %(radius)s)"
        )
        p["radius"] = radius_km * 1000
    if art_form:
        where.append("s.art_form = %(art_form)s")
        p["art_form"] = art_form
    if max_price is not None:
        where.append(
            "coalesce(case when s.deal_active then s.deal_price end, s.price) <= %(max_price)s"
        )
        p["max_price"] = max_price
    if deals:
        where.append("s.deal_active and s.deal_price is not null")
    if family:
        where.append("s.family_friendly")
    if story_language:
        where.append("%(story_language)s = any(s.story_languages)")
        p["story_language"] = story_language
    if q:
        where.append(
            "(s.title ilike %(q)s or a.troupe_name ilike %(q)s or v.name ilike %(q)s "
            "or v.area ilike %(q)s or af.name::text ilike %(q)s)"
        )
        p["q"] = f"%{q.strip()}%"
    order = (
        "distance_km nulls last, s.starts_at"
        if sort == "distance" and has_loc
        else "s.starts_at, distance_km nulls last"
    )
    sql = f"{show_select(has_loc)} where {' and '.join(where)} order by {order} limit %(limit)s"
    cur = await conn.execute(sql, p)
    return [shape_show(r, lang) for r in await cur.fetchall()]


@router.get("/shows/{show_id}")
async def get_show(
    show_id: UUID,
    conn: Conn,
    lat: float | None = None,
    lng: float | None = None,
    lang: str = "en",
) -> dict[str, Any]:
    has_loc = lat is not None and lng is not None
    cur = await conn.execute(
        f"{show_select(has_loc)} where s.id = %(id)s and s.status <> 'draft'",
        {"id": show_id, "lat": lat, "lng": lng},
    )
    row = await cur.fetchone()
    if not row:
        raise not_found("show")
    return shape_show(row, lang)


# ---------------------------------------------------------------------------
# Artist: manage own shows
# ---------------------------------------------------------------------------


class ShowIn(BaseModel):
    venue_id: UUID
    art_form: str
    title: str = Field(min_length=3, max_length=120)
    description: str | None = Field(default=None, max_length=2000)
    starts_at: datetime
    duration_min: int = Field(gt=0, le=600)
    seats_total: int = Field(gt=0, le=5000)
    price: int = Field(ge=0, le=100_000)
    media: list[str] = []
    story_languages: list[str] = []
    family_friendly: bool = True
    accessibility_notes: str | None = Field(default=None, max_length=500)

    @model_validator(mode="after")
    def _tz(self) -> "ShowIn":
        if self.starts_at.tzinfo is None:
            raise ValueError("starts_at needs a timezone")
        return self


class ShowPatch(BaseModel):
    venue_id: UUID | None = None
    title: str | None = Field(default=None, min_length=3, max_length=120)
    description: str | None = Field(default=None, max_length=2000)
    starts_at: datetime | None = None
    duration_min: int | None = Field(default=None, gt=0, le=600)
    seats_total: int | None = Field(default=None, gt=0, le=5000)
    price: int | None = Field(default=None, ge=0, le=100_000)
    media: list[str] | None = None
    story_languages: list[str] | None = None
    family_friendly: bool | None = None
    accessibility_notes: str | None = None


async def _own_show(conn: Conn, show_id: UUID, artist_id: UUID, lock: bool = False):
    cur = await conn.execute(
        f"""select s.*, st.seats_taken from public.shows s
            join public.show_stats st on st.show_id = s.id
            where s.id = %s{" for update of s" if lock else ""}""",
        (show_id,),
    )
    row = await cur.fetchone()
    if not row or row["artist_id"] != artist_id:
        raise not_found("show")
    return row


async def _owner_view(conn: Conn, show_id: UUID) -> dict[str, Any]:
    cur = await conn.execute(f"{show_select(False)} where s.id = %(id)s", {"id": show_id})
    return shape_show(await cur.fetchone(), owner=True)


async def _audit(conn: Conn, actor: UUID, action: str, data: dict[str, Any]) -> None:
    from psycopg.types.json import Jsonb

    await conn.execute(
        "insert into public.audit_log (actor_id, action, data) values (%s, %s, %s)",
        (actor, action, Jsonb(data)),
    )


@router.get("/me/shows")
async def my_shows(
    artist: Artist,
    conn: Conn,
    status: Literal["all", "draft", "published", "cancelled", "completed"] = "all",
) -> list[dict[str, Any]]:
    where = "s.artist_id = %(aid)s" + ("" if status == "all" else " and s.status = %(status)s")
    cur = await conn.execute(
        f"{show_select(False)} where {where} order by s.starts_at desc",
        {"aid": artist["artist_id"], "status": status},
    )
    return [shape_show(r, owner=True) for r in await cur.fetchall()]


@router.post("/shows", status_code=201)
async def create_show(body: ShowIn, artist: Artist, conn: Conn) -> dict[str, Any]:
    cur = await conn.execute(
        """insert into public.shows (artist_id, venue_id, art_form, title, description, starts_at,
             duration_min, seats_total, price, media, story_languages, family_friendly,
             accessibility_notes)
           values (%(artist_id)s, %(venue_id)s, %(art_form)s, %(title)s, %(description)s,
             %(starts_at)s, %(duration_min)s, %(seats_total)s, %(price)s, %(media)s,
             %(story_languages)s, %(family_friendly)s, %(accessibility_notes)s)
           returning id""",
        {**body.model_dump(), "artist_id": artist["artist_id"]},
    )
    show_id = (await cur.fetchone())["id"]
    return await _owner_view(conn, show_id)


@router.patch("/shows/{show_id}")
async def update_show(show_id: UUID, body: ShowPatch, artist: Artist, conn: Conn) -> dict[str, Any]:
    changes = body.model_dump(exclude_unset=True)
    async with conn.transaction():
        show = await _own_show(conn, show_id, artist["artist_id"], lock=True)
        if show["status"] in ("cancelled", "completed"):
            raise AppError(409, "show_closed", "This show can no longer be changed.")
        if "seats_total" in changes and changes["seats_total"] < show["seats_taken"]:
            raise AppError(
                409,
                "seats_below_sold",
                f"{show['seats_taken']} seats are already booked.",
                seats_taken=show["seats_taken"],
            )
        if changes:
            sets = ", ".join(f"{k} = %({k})s" for k in changes)
            await conn.execute(
                f"update public.shows set {sets} where id = %(id)s", {**changes, "id": show_id}
            )
    return await _owner_view(conn, show_id)


@router.post("/shows/{show_id}/publish")
async def publish_show(show_id: UUID, artist: Artist, conn: Conn) -> dict[str, Any]:
    async with conn.transaction():
        show = await _own_show(conn, show_id, artist["artist_id"], lock=True)
        if show["status"] != "draft":
            raise AppError(409, "not_a_draft", "Only drafts can be published.")
        if show["starts_at"] < datetime.now(UTC) + timedelta(minutes=30):
            raise AppError(409, "too_soon", "The show must start at least 30 minutes from now.")
        await conn.execute(
            "update public.shows set status = 'published', published_at = now() where id = %s",
            (show_id,),
        )
        await _audit(conn, artist["id"], "show.publish", {"show_id": str(show_id)})
    return await _owner_view(conn, show_id)


@router.post("/shows/{show_id}/unpublish")
async def unpublish_show(show_id: UUID, artist: Artist, conn: Conn) -> dict[str, Any]:
    """Undo a publish (10-second undo bar) — only while nobody has booked."""
    async with conn.transaction():
        show = await _own_show(conn, show_id, artist["artist_id"], lock=True)
        if show["status"] != "published":
            raise AppError(409, "not_published", "This show is not published.")
        if show["seats_taken"] > 0:
            raise AppError(409, "has_bookings", "People have already booked this show.")
        await conn.execute(
            "update public.shows set status = 'draft', published_at = null where id = %s",
            (show_id,),
        )
        await _audit(conn, artist["id"], "show.unpublish", {"show_id": str(show_id)})
    return await _owner_view(conn, show_id)


@router.post("/shows/{show_id}/cancel")
async def cancel_show(show_id: UUID, artist: Artist, conn: Conn) -> dict[str, Any]:
    """Cancel and refund every booking (TEST MODE refunds)."""
    async with conn.transaction():
        show = await _own_show(conn, show_id, artist["artist_id"], lock=True)
        if show["status"] in ("cancelled", "completed"):
            raise AppError(409, "show_closed", "This show can no longer be changed.")
        await conn.execute(
            "update public.shows set status = 'cancelled', cancelled_at = now() where id = %s",
            (show_id,),
        )
        cur = await conn.execute(
            """update public.bookings set status = case when status = 'confirmed' then 'refunded'
                                                       else 'cancelled' end,
                                          cancelled_at = now()
               where show_id = %s and status in ('pending', 'confirmed')
               returning payment_id, status""",
            (show_id,),
        )
        refunded = [r["payment_id"] for r in await cur.fetchall() if r["status"] == "refunded"]
        await conn.execute(
            """update public.referral_earnings set status = 'cancelled'
               where booking_id in (select id from public.bookings where show_id = %s)""",
            (show_id,),
        )
        if refunded:
            await conn.execute(
                "update public.payments set status = 'refunded' where id = any(%s)", (refunded,)
            )
        await _audit(
            conn, artist["id"], "show.cancel", {"show_id": str(show_id), "refunds": len(refunded)}
        )
    from app.jobs.proactive import show_cancelled

    await show_cancelled(conn, show_id)
    return await _owner_view(conn, show_id)
