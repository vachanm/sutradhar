"""Speech → text with Sarvam saaras (original language + English, in parallel)."""

import asyncio
import json
from dataclasses import dataclass

from app.core.config import get_settings
from app.voice import sarvam


@dataclass(frozen=True)
class Transcript:
    original: str
    english: str
    language: str | None  # app code: ml, kn, hi…


async def _call(wav: bytes, mode: str, keyterms: list[str]) -> dict:
    data = {"model": get_settings().stt_model, "mode": mode}
    if keyterms:
        data["keyterms"] = json.dumps([k[:64] for k in keyterms[:50]])
    return await sarvam.request(
        "/speech-to-text",
        data=data,
        files={"file": ("speech.wav", wav, "audio/wav")},
        timeout=40,
        retries=1,
    )


async def transcribe(wav: bytes, keyterms: list[str] | None = None) -> Transcript:
    """Keyterms (venue, troupe, art-form names) help recognise proper nouns."""
    kt = keyterms or []
    orig, eng = await asyncio.gather(_call(wav, "transcribe", kt), _call(wav, "translate", kt))
    return Transcript(
        original=(orig.get("transcript") or "").strip(),
        english=(eng.get("transcript") or "").strip(),
        language=sarvam.app_lang(orig.get("language_code")),
    )
