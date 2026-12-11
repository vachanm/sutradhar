"""Shared show SELECT and response shaping."""

from typing import Any

SHOW_SELECT = """
select s.*, st.seats_taken, st.seats_sold, st.revenue, st.checked_in,
       af.name as af_name, af.icon as af_icon,
       a.troupe_name, a.verified as artist_verified, a.avatar_media as artist_avatar,
       ar.rating as artist_rating, ar.reviews as artist_reviews,
       v.name as v_name, v.address as v_address, v.area as v_area, v.type as v_type,
       extensions.st_y(v.location::extensions.geometry) as v_lat,
       extensions.st_x(v.location::extensions.geometry) as v_lng,
       {distance} as distance_km
from public.shows s
join public.show_stats st on st.show_id = s.id
join public.art_forms af on af.slug = s.art_form
join public.artists a on a.id = s.artist_id
join public.venues v on v.id = s.venue_id
left join public.artist_ratings ar on ar.artist_id = s.artist_id
"""

DISTANCE = "extensions.st_distance(v.location, public.geo_point(%(lat)s, %(lng)s)) / 1000.0"


def show_select(with_distance: bool) -> str:
    return SHOW_SELECT.format(distance=DISTANCE if with_distance else "null::float")


def localise(names: dict[str, str] | None, lang: str) -> str:
    names = names or {}
    return names.get(lang) or names.get("en") or next(iter(names.values()), "")


def shape_show(r: dict[str, Any], lang: str = "en", owner: bool = False) -> dict[str, Any]:
    deal = bool(r["deal_active"] and r["deal_price"] is not None)
    artist_pct = float(r["artist_share_percent"])
    village_pct = float(r["village_fund_percent"])
    out: dict[str, Any] = {
        "id": r["id"],
        "title": r["title"],
        "description": (r.get("description_translations") or {}).get(lang) or r["description"],
        "art_form": r["art_form"],
        "art_form_name": localise(r["af_name"], lang),
        "art_form_icon": r["af_icon"],
        "starts_at": r["starts_at"],
        "duration_min": r["duration_min"],
        "status": r["status"],
        "seats_total": r["seats_total"],
        "seats_taken": r["seats_taken"],
        "seats_left": max(0, r["seats_total"] - r["seats_taken"]),
        "price": r["price"],
        "deal_price": r["deal_price"] if deal else None,
        "deal_active": deal,
        "effective_price": r["deal_price"] if deal else r["price"],
        "media": r["media"],
        "story_languages": r["story_languages"],
        "family_friendly": r["family_friendly"],
        "accessibility_notes": r["accessibility_notes"],
        "split": {
            "artist_percent": artist_pct,
            "village_percent": village_pct,
            "platform_percent": round(100 - artist_pct - village_pct, 2),
        },
        "artist": {
            "id": r["artist_id"],
            "troupe_name": r["troupe_name"],
            "verified": r["artist_verified"],
            "avatar": r["artist_avatar"],
            "rating": float(r["artist_rating"]) if r["artist_rating"] is not None else None,
            "reviews": r["artist_reviews"] or 0,
        },
        "venue": {
            "id": r["venue_id"],
            "name": r["v_name"],
            "address": r["v_address"],
            "area": r["v_area"],
            "type": r["v_type"],
            "lat": r["v_lat"],
            "lng": r["v_lng"],
        },
        "distance_km": round(r["distance_km"], 1) if r["distance_km"] is not None else None,
    }
    if owner:
        out["seats_sold"] = r["seats_sold"]
        out["revenue"] = r["revenue"]
        out["checked_in"] = r["checked_in"]
    return out
