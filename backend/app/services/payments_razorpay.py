"""Razorpay TEST MODE: payment links, signature checks, refunds.

Docs: https://razorpay.com/docs/api/payments/payment-links/ . Signature formula
taken from the official SDK (razorpay 2.0.1, utility.verify_payment_link_signature):
HMAC-SHA256(key_secret, f"{link_id}|{reference_id}|{status}|{payment_id}") as hex.
"""

import hashlib
import hmac
import time
from typing import Any

import httpx

from app.core.config import get_settings
from app.core.errors import AppError

API = "https://api.razorpay.com/v1"
LINK_MINUTES = 20  # Razorpay requires expire_by at least 15 minutes ahead


def enabled() -> bool:
    s = get_settings()
    return bool(s.razorpay_key_id and s.razorpay_key_secret)


def _auth() -> tuple[str, str]:
    s = get_settings()
    if not s.razorpay_key_id.startswith("rzp_test_"):
        # Safety: this prototype must never touch live money.
        raise AppError(503, "payments_unavailable", "Online payment is not available right now.")
    return s.razorpay_key_id, s.razorpay_key_secret


def link_signature(link_id: str, reference_id: str, status: str, payment_id: str) -> str:
    msg = f"{link_id}|{reference_id}|{status}|{payment_id}"
    return hmac.new(
        get_settings().razorpay_key_secret.encode(), msg.encode(), hashlib.sha256
    ).hexdigest()


def verify_link_signature(
    link_id: str, reference_id: str, status: str, payment_id: str, signature: str
) -> bool:
    if not (link_id and reference_id and status and payment_id and signature):
        return False
    expected = link_signature(link_id, reference_id, status, payment_id)
    return hmac.compare_digest(expected, signature)


async def _call(method: str, path: str, json: dict[str, Any] | None = None) -> dict[str, Any]:
    try:
        async with httpx.AsyncClient(timeout=20, auth=_auth()) as c:
            r = await c.request(method, f"{API}{path}", json=json)
    except httpx.HTTPError as e:
        raise AppError(
            502, "payments_unavailable", "Could not reach the payment service. Try again."
        ) from e
    if r.status_code >= 400:
        desc = (r.json().get("error") or {}).get("description", "") if r.content else ""
        raise AppError(
            502, "payments_unavailable", "The payment service said no. Try again.", detail=desc
        )
    return r.json()


async def create_link(
    *,
    amount_rupees: int,
    reference_id: str,
    description: str,
    callback_url: str,
    customer_name: str | None,
    customer_phone: str | None,
) -> dict[str, Any]:
    body: dict[str, Any] = {
        "amount": amount_rupees * 100,  # paise
        "currency": "INR",
        "accept_partial": False,
        "reference_id": reference_id[:40],
        "description": description[:255],
        "expire_by": int(time.time()) + LINK_MINUTES * 60,
        "notify": {"sms": False, "email": False},
        "reminder_enable": False,
        "callback_url": callback_url,
        "callback_method": "get",
    }
    if customer_phone:
        body["customer"] = {"name": customer_name or "Sutradhar guest", "contact": customer_phone}
    return await _call("POST", "/payment_links", body)


async def fetch_link(link_id: str) -> dict[str, Any]:
    return await _call("GET", f"/payment_links/{link_id}")


async def refund(payment_id: str) -> dict[str, Any]:
    return await _call("POST", f"/payments/{payment_id}/refund", {"speed": "normal"})
