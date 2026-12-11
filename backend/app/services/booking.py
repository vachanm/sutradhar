"""Booking and ticket rules, kept pure so they are easy to test."""

from dataclasses import dataclass
from datetime import datetime, timedelta
from typing import Any, Literal
from uuid import UUID

from app.core.errors import AppError

HOLD_MINUTES = 10
MAX_QTY = 20
# Customers can still book until this long after the start.
LATE_BOOKING = timedelta(minutes=15)
# Confirmed bookings are refundable until this long before the show (TEST MODE refunds).
REFUND_CUTOFF = timedelta(hours=24)


@dataclass(frozen=True)
class Price:
    each: int
    deal_applied: bool


def effective_price(show: dict[str, Any]) -> Price:
    if show.get("deal_active") and show.get("deal_price") is not None:
        return Price(int(show["deal_price"]), True)
    return Price(int(show["price"]), False)


def check_bookable(show: dict[str, Any], now: datetime) -> None:
    if show["status"] != "published":
        raise AppError(409, "not_on_sale", "This show is not taking bookings.")
    if show["starts_at"] + LATE_BOOKING < now:
        raise AppError(409, "show_started", "This show has already started.")


def check_seats(qty: int, seats_total: int, seats_taken: int) -> None:
    if qty < 1 or qty > MAX_QTY:
        raise AppError(400, "invalid_qty", f"Choose between 1 and {MAX_QTY} seats.")
    left = max(0, seats_total - seats_taken)
    if left == 0:
        raise AppError(409, "sold_out", "This show is sold out.", seats_left=0)
    if qty > left:
        raise AppError(409, "not_enough_seats", f"Only {left} seats are left.", seats_left=left)


def can_refund(starts_at: datetime, now: datetime) -> bool:
    return starts_at - now >= REFUND_CUTOFF


CheckInResult = Literal["valid", "used", "invalid", "wrong_show"]


def decide_check_in(
    ticket: dict[str, Any] | None,
    my_artist_id: UUID | str,
    expected_show_id: UUID | str | None = None,
) -> CheckInResult:
    """What the door scanner should say for a scanned token."""
    if ticket is None or ticket.get("booking_status") != "confirmed":
        return "invalid"
    if str(ticket["artist_id"]) != str(my_artist_id):
        return "wrong_show"
    if expected_show_id is not None and str(ticket["show_id"]) != str(expected_show_id):
        return "wrong_show"
    if ticket.get("checked_in_at") is not None:
        return "used"
    return "valid"


def guide_hours(starts_at: datetime, ends_at: datetime) -> float:
    """Slot length in hours, rounded to the nearest half hour (minimum 1)."""
    hours = (ends_at - starts_at).total_seconds() / 3600
    return max(1.0, round(hours * 2) / 2)


def guide_amount(rate_hour: int, hours: float) -> int:
    return int(round(rate_hour * hours))
