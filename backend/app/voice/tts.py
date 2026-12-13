"""Text → speech with Sarvam bulbul, cached on disk (repeated phrases cost nothing)."""

import base64
import hashlib
import re
from pathlib import Path

from app.core.config import get_settings
from app.voice import sarvam

MAX_CHARS = 2400


def _clean(text: str) -> str:
    text = re.sub(r"[*_#`>]+", "", text)  # no markdown read aloud
    text = re.sub(r"\s+", " ", text).strip()
    if len(text) > MAX_CHARS:
        cut = text[:MAX_CHARS]
        text = cut[: max(cut.rfind("."), cut.rfind("।"), MAX_CHARS // 2)] or cut
    return text


def cache_dir() -> Path:
    d = get_settings().cache_dir / "tts"
    d.mkdir(parents=True, exist_ok=True)
    return d


def audio_path(key: str) -> Path | None:
    if not re.fullmatch(r"[a-f0-9]{32}", key):
        return None
    p = cache_dir() / f"{key}.mp3"
    return p if p.exists() else None


async def speak(text: str, lang: str) -> str:
    """Returns the cache key; serve it at /voice/audio/{key}.mp3."""
    s = get_settings()
    text = _clean(text)
    code = sarvam.lang_code(lang)
    key = hashlib.sha256(f"{s.tts_model}|{code}|{text}".encode()).hexdigest()[:32]
    path = cache_dir() / f"{key}.mp3"
    if not path.exists() and text:
        res = await sarvam.request(
            "/text-to-speech",
            json={
                "text": text,
                "language_code": code,
                "model": s.tts_model,
                "output_audio_codec": "mp3",
                "pace": 0.95,
            },
            timeout=40,
        )
        audio = base64.b64decode("".join(res.get("audios") or []))
        tmp = path.with_suffix(".tmp")
        tmp.write_bytes(audio)
        tmp.replace(path)
    return key


def audio_url(key: str) -> str:
    return f"/voice/audio/{key}.mp3"
