"""Razorpay signature checks and guide add-on pricing."""

import hashlib
import hmac
from datetime import UTC, datetime, timedelta

import pytest

from app.services import payments_razorpay as rzp
from app.services.booking import guide_amount, guide_hours

SECRET = "test_secret_abc123"


@pytest.fixture(autouse=True)
def _keys(monkeypatch):
    from app.core.config import get_settings

    monkeypatch.setenv("RAZORPAY_KEY_ID", "rzp_test_dummy")
    monkeypatch.setenv("RAZORPAY_KEY_SECRET", SECRET)
    get_settings.cache_clear()
    yield
    get_settings.cache_clear()


def sdk_style(link, ref, status, pay):
    """Same formula as razorpay-python 2.0.1 verify_payment_link_signature."""
    msg = f"{link}|{ref}|{status}|{pay}"
    return hmac.new(SECRET.encode(), msg.encode(), hashlib.sha256).hexdigest()


def test_valid_signature_accepted():
    sig = sdk_style("plink_A", "bk_1", "paid", "pay_X")
    assert rzp.verify_link_signature("plink_A", "bk_1", "paid", "pay_X", sig)


@pytest.mark.parametrize(
    "field,value",
    [(0, "plink_B"), (1, "bk_2"), (2, "partially_paid"), (3, "pay_Y")],
)
def test_any_changed_field_rejected(field, value):
    args = ["plink_A", "bk_1", "paid", "pay_X"]
    sig = sdk_style(*args)
    args[field] = value
    assert not rzp.verify_link_signature(*args, sig)


def test_missing_parts_rejected():
    sig = sdk_style("plink_A", "bk_1", "paid", "pay_X")
    assert not rzp.verify_link_signature("plink_A", "", "paid", "pay_X", sig)
    assert not rzp.verify_link_signature("plink_A", "bk_1", "paid", "pay_X", "")


def test_live_keys_refused(monkeypatch):
    from app.core.config import get_settings
    from app.core.errors import AppError

    monkeypatch.setenv("RAZORPAY_KEY_ID", "rzp_live_should_never_be_used")
    get_settings.cache_clear()
    with pytest.raises(AppError):
        rzp._auth()


def test_guide_pricing():
    t = datetime(2026, 12, 12, 9, 0, tzinfo=UTC)
    assert guide_hours(t, t + timedelta(hours=2)) == 2.0
    assert guide_hours(t, t + timedelta(minutes=90)) == 1.5
    assert guide_hours(t, t + timedelta(minutes=20)) == 1.0  # minimum one hour
    assert guide_amount(500, 1.5) == 750
    assert guide_amount(450, 2.0) == 900
