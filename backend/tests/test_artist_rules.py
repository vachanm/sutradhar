"""Fair-price suggestion and troupe split."""

import pytest

from app.core.errors import AppError
from app.services.pricing import suggest_price
from app.services.troupe import Member, split_amount, validate_shares


def test_price_for_demo_troupe():
    # Rajan's troupe: 5 performers, 50 seats, ~10 km away, similar shows ₹400–450.
    s = suggest_price(troupe_size=5, seats=50, travel_km=10, similar_prices=[400, 400, 450])
    assert s.total_cost == 5 * (1200 + 200 + 250) + 300
    # 8550 / (50 × 0.7 × 0.8) = 305.4 → 310
    assert s.break_even_price == 310
    assert s.suggested_price == 400
    assert (s.similar_min, s.similar_median, s.similar_max) == (400, 400, 450)


def test_price_never_below_break_even():
    s = suggest_price(troupe_size=12, seats=40, travel_km=80, similar_prices=[200, 250])
    assert s.suggested_price >= s.break_even_price


def test_price_without_market_data():
    s = suggest_price(troupe_size=3, seats=20, travel_km=0, similar_prices=[])
    assert s.similar_count == 0 and s.similar_median is None
    assert s.suggested_price >= s.break_even_price


def test_split_adds_up_exactly():
    members = [
        Member("Rajan", 30),
        Member("Anil", 17.5),
        Member("Sreejith", 17.5),
        Member("Vishnu", 17.5),
        Member("Akhil", 17.5),
    ]
    parts = split_amount(10_001, members)
    assert sum(p["amount"] for p in parts) == 10_001
    assert parts[0]["amount"] == 3001  # leftover rupee goes to the largest remainder (0.30)


def test_split_rejects_bad_shares():
    with pytest.raises(AppError) as e:
        validate_shares([Member("A", 60), Member("B", 30)])
    assert e.value.code == "shares_not_100"
    with pytest.raises(AppError):
        validate_shares([])
    with pytest.raises(AppError):
        validate_shares([Member("A", 120), Member("B", -20)])
