"""Fair-price suggestion for a show (CLAUDE.md §5.2).

Cost side: troupe members × (day rate + rehearsal + costume/food) + round-trip travel.
Market side: prices of similar shows (same art form, nearby). The artist decides; we
only explain. All amounts are whole rupees.
"""

import math
from dataclasses import asdict, dataclass
from statistics import median

DAY_RATE_PER_MEMBER = 1200
REHEARSAL_PER_MEMBER = 200
COSTUME_FOOD_PER_MEMBER = 250
TRAVEL_PER_KM = 15  # per km, each way
EXPECTED_FILL = 0.7  # plan to cover costs at 70% full


def round_up(x: float, step: int = 10) -> int:
    return int(math.ceil(x / step) * step)


def round_near(x: float, step: int = 50) -> int:
    return int(round(x / step) * step)


@dataclass(frozen=True)
class CostLine:
    key: str  # i18n key suffix in the app: pricing.<key>
    amount: int
    detail: str


@dataclass(frozen=True)
class Suggestion:
    lines: list[CostLine]
    total_cost: int
    break_even_price: int
    suggested_price: int
    similar_min: int | None
    similar_median: int | None
    similar_max: int | None
    similar_count: int
    expected_fill_percent: int
    artist_share_percent: float

    def to_dict(self) -> dict:
        d = asdict(self)
        d["lines"] = [asdict(line) for line in self.lines]
        return d


def suggest_price(
    *,
    troupe_size: int,
    seats: int,
    travel_km: float,
    similar_prices: list[int],
    artist_share_percent: float = 80,
) -> Suggestion:
    troupe_size = max(1, troupe_size)
    seats = max(1, seats)
    travel_km = max(0.0, travel_km)
    lines = [
        CostLine(
            "performers",
            troupe_size * DAY_RATE_PER_MEMBER,
            f"{troupe_size} × {DAY_RATE_PER_MEMBER}",
        ),
        CostLine(
            "rehearsal",
            troupe_size * REHEARSAL_PER_MEMBER,
            f"{troupe_size} × {REHEARSAL_PER_MEMBER}",
        ),
        CostLine(
            "costumeFood",
            troupe_size * COSTUME_FOOD_PER_MEMBER,
            f"{troupe_size} × {COSTUME_FOOD_PER_MEMBER}",
        ),
        CostLine(
            "travel",
            round(travel_km * 2 * TRAVEL_PER_KM),
            f"{round(travel_km)} km × 2 × {TRAVEL_PER_KM}",
        ),
    ]
    total = sum(line.amount for line in lines)
    # The troupe receives artist_share% of each ticket; cover costs at the expected fill.
    per_seat_needed = total / (seats * EXPECTED_FILL * artist_share_percent / 100)
    break_even = round_up(per_seat_needed)

    prices = sorted(p for p in similar_prices if p > 0)
    if prices:
        lo, mid, hi = prices[0], int(median(prices)), prices[-1]
        suggested = max(break_even, round_near(mid))
        suggested = min(suggested, max(break_even, round_near(hi * 1.2)))
    else:
        lo = mid = hi = None
        suggested = round_near(max(break_even, 50)) if break_even > 25 else 50
        suggested = max(suggested, break_even)
    return Suggestion(
        lines=lines,
        total_cost=total,
        break_even_price=break_even,
        suggested_price=suggested,
        similar_min=lo,
        similar_median=mid,
        similar_max=hi,
        similar_count=len(prices),
        expected_fill_percent=int(EXPECTED_FILL * 100),
        artist_share_percent=artist_share_percent,
    )
