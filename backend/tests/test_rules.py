"""Pure rules: phones, tokens, booking, refunds and door check-in."""

from datetime import UTC, datetime, timedelta

import pytest

from app.core.errors import AppError
from app.core.security import create_token, decode_token, hash_code, normalise_phone
from app.services.booking import (
    can_refund,
    check_bookable,
    check_seats,
    decide_check_in,
    effective_price,
)

NOW = datetime(2026, 12, 11, 12, 0, tzinfo=UTC)


@pytest.fixture(autouse=True)
def _secret(monkeypatch):
    from app.core.config import get_settings

    monkeypatch.setenv("APP_JWT_SECRET", "test-secret-" + "x" * 32)
    get_settings.cache_clear()
    yield
    get_settings.cache_clear()


# --- phones -----------------------------------------------------------------


@pytest.mark.parametrize(
    "raw",
    ["9000000101", "+91 90000 00101", "919000000101", "090000-00101", " 90000 00101 "],
)
def test_phone_formats_normalise(raw):
    assert normalise_phone(raw) == "+919000000101"


@pytest.mark.parametrize("raw", ["12345", "5000000101", "+1 415 555 0100", "", "abcdefghij"])
def test_bad_phones_rejected(raw):
    with pytest.raises(AppError) as e:
        normalise_phone(raw)
    assert e.value.code == "invalid_phone"


# --- tokens & OTP -------------------------------------------------------------


def test_token_round_trip():
    t = create_token("abc", "artist")
    claims = decode_token(t)
    assert claims["sub"] == "abc" and claims["role"] == "artist"


def test_expired_token_rejected():
    t = create_token("abc", "customer", now=datetime.now(UTC) - timedelta(days=400))
    with pytest.raises(AppError) as e:
        decode_token(t)
    assert e.value.code == "session_expired"


def test_tampered_token_rejected():
    t = create_token("abc", "customer")
    with pytest.raises(AppError) as e:
        decode_token(t[:-3] + ("aaa" if t[-3:] != "aaa" else "bbb"))
    assert e.value.code == "not_signed_in"


def test_otp_hash_binds_phone_and_code():
    h = hash_code("+919000000101", "123456")
    assert h == hash_code("+919000000101", "123456")
    assert h != hash_code("+919000000102", "123456")
    assert h != hash_code("+919000000101", "123457")


# --- booking -----------------------------------------------------------------


def show(**kw):
    base = {
        "status": "published",
        "starts_at": NOW + timedelta(hours=6),
        "price": 400,
        "deal_price": None,
        "deal_active": False,
    }
    return {**base, **kw}


def test_price_uses_deal_only_when_active():
    assert effective_price(show()).each == 400
    assert effective_price(show(deal_price=300)).each == 400
    p = effective_price(show(deal_price=300, deal_active=True))
    assert p.each == 300 and p.deal_applied


def test_bookable_rules():
    check_bookable(show(), NOW)
    check_bookable(show(starts_at=NOW - timedelta(minutes=10)), NOW)  # late arrivals OK
    for s, code in [
        (show(status="draft"), "not_on_sale"),
        (show(status="cancelled"), "not_on_sale"),
        (show(starts_at=NOW - timedelta(minutes=20)), "show_started"),
    ]:
        with pytest.raises(AppError) as e:
            check_bookable(s, NOW)
        assert e.value.code == code


def test_seat_rules():
    check_seats(2, 50, 30)
    check_seats(20, 50, 30)
    with pytest.raises(AppError) as e:
        check_seats(21, 50, 30)
    assert e.value.code == "invalid_qty"
    with pytest.raises(AppError) as e:
        check_seats(3, 50, 48)
    assert e.value.code == "not_enough_seats" and e.value.extra["seats_left"] == 2
    with pytest.raises(AppError) as e:
        check_seats(1, 50, 50)
    assert e.value.code == "sold_out"
    with pytest.raises(AppError):
        check_seats(0, 50, 0)


def test_refund_cutoff_24h():
    assert can_refund(NOW + timedelta(hours=25), NOW)
    assert not can_refund(NOW + timedelta(hours=23), NOW)


# --- door check-in -------------------------------------------------------------

ARTIST = "20000000-0000-0000-0000-000000000001"
SHOW = "40000000-0000-0000-0000-000000000001"


def ticket(**kw):
    base = {
        "booking_status": "confirmed",
        "artist_id": ARTIST,
        "show_id": SHOW,
        "checked_in_at": None,
    }
    return {**base, **kw}


def test_check_in_decisions():
    assert decide_check_in(ticket(), ARTIST) == "valid"
    assert decide_check_in(ticket(), ARTIST, SHOW) == "valid"
    assert decide_check_in(ticket(checked_in_at=NOW), ARTIST) == "used"
    assert decide_check_in(None, ARTIST) == "invalid"
    assert decide_check_in(ticket(booking_status="refunded"), ARTIST) == "invalid"
    assert decide_check_in(ticket(artist_id="someone-else"), ARTIST) == "wrong_show"
    assert decide_check_in(ticket(), ARTIST, "another-show") == "wrong_show"
