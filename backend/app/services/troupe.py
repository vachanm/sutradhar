"""Troupe split: divide a payout among members by share percent, to the rupee."""

from dataclasses import dataclass

from app.core.errors import AppError


@dataclass(frozen=True)
class Member:
    name: str
    share_percent: float


def validate_shares(members: list[Member]) -> None:
    if not members:
        raise AppError(400, "troupe_empty", "Add at least one member.")
    if any(m.share_percent < 0 or m.share_percent > 100 for m in members):
        raise AppError(400, "invalid_share", "Each share must be between 0 and 100.")
    total = round(sum(m.share_percent for m in members), 2)
    if total != 100:
        raise AppError(
            400,
            "shares_not_100",
            f"Shares add up to {total}%, they must add up to 100%.",
            total=total,
        )


def split_amount(amount: int, members: list[Member]) -> list[dict]:
    """Largest-remainder rounding so the parts always add up to `amount` exactly."""
    validate_shares(members)
    raw = [amount * m.share_percent / 100 for m in members]
    floors = [int(x) for x in raw]
    left = amount - sum(floors)
    order = sorted(range(len(members)), key=lambda i: raw[i] - floors[i], reverse=True)
    for i in order[:left]:
        floors[i] += 1
    return [
        {"name": m.name, "share_percent": m.share_percent, "amount": a}
        for m, a in zip(members, floors, strict=True)
    ]
