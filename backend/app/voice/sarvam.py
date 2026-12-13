"""Thin Sarvam AI client with retries. Docs: https://docs.sarvam.ai (checked Dec 2026)."""

import asyncio
import logging
from typing import Any

import httpx

from app.core.config import get_settings
from app.core.errors import AppError

log = logging.getLogger(__name__)

API = "https://api.sarvam.ai"
RETRY_STATUS = {429, 500, 502, 503, 504}


def _headers() -> dict[str, str]:
    key = get_settings().sarvam_api_key
    if not key:
        raise AppError(503, "voice_unavailable", "Voice is not set up yet.")
    return {"api-subscription-key": key}


async def request(
    path: str,
    *,
    json: dict[str, Any] | None = None,
    data: dict[str, Any] | None = None,
    files: dict[str, Any] | None = None,
    timeout: float = 30,
    retries: int = 2,
) -> dict[str, Any]:
    """POST with retry + backoff on 429/5xx/network errors."""
    last: Exception | None = None
    for attempt in range(retries + 1):
        try:
            async with httpx.AsyncClient(timeout=timeout) as c:
                r = await c.post(
                    f"{API}{path}", headers=_headers(), json=json, data=data, files=files
                )
            if r.status_code in RETRY_STATUS and attempt < retries:
                await asyncio.sleep(0.4 * (2**attempt))
                continue
            if r.status_code == 402:
                log.error("sarvam %s -> 402: the Sarvam account has no credits left", path)
                raise AppError(
                    503, "voice_no_credits", "Voice is paused: the voice service is out of credits."
                )
            if r.status_code >= 400:
                detail = r.text[:300]
                raise AppError(
                    502, "voice_unavailable", "The voice service had a problem.", detail=detail
                )
            return r.json()
        except httpx.HTTPError as e:
            last = e
            if attempt < retries:
                await asyncio.sleep(0.4 * (2**attempt))
    raise AppError(502, "voice_unavailable", "Could not reach the voice service.") from last


def lang_code(app_lang: str) -> str:
    """App language (ml, or…) → Sarvam code (ml-IN, od-IN…)."""
    from app.services.languages import SARVAM_CODES

    return SARVAM_CODES.get(app_lang, "en-IN")


def app_lang(sarvam_code: str | None) -> str | None:
    if not sarvam_code:
        return None
    base = sarvam_code.split("-")[0]
    return "or" if base == "od" else base
