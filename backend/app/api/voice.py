"""Voice utilities: read-aloud (TTS), speech-to-text, cached audio files."""

from pathlib import Path
from typing import Any

from fastapi import APIRouter, Form, UploadFile
from fastapi.responses import FileResponse
from pydantic import BaseModel, Field

from app.core.errors import AppError, not_found
from app.core.security import Profile
from app.services.languages import LANGUAGE_CODES
from app.voice import audio, stt, tts

router = APIRouter(prefix="/voice", tags=["voice"])

MAX_UPLOAD = 4 * 1024 * 1024  # ~4 MB is minutes of 32 kbps AAC; we only use 29.5 s


class TtsIn(BaseModel):
    text: str = Field(min_length=1, max_length=2400)
    language: str = "en"


@router.post("/tts")
async def speak(body: TtsIn, profile: Profile) -> dict[str, Any]:
    """Read-aloud for any screen. Cached, so repeated phrases are instant."""
    lang = body.language if body.language in LANGUAGE_CODES else "en"
    key = await tts.speak(body.text, lang)
    return {"url": tts.audio_url(key), "language": lang}


@router.get("/audio/{name}")
async def audio_file(name: str) -> FileResponse:
    key = name.removesuffix(".mp3")
    path = tts.audio_path(key)
    if not path:
        raise not_found("audio")
    return FileResponse(
        path, media_type="audio/mpeg", headers={"Cache-Control": "public, max-age=604800"}
    )


async def read_upload(file: UploadFile) -> tuple[bytes, str]:
    data = await file.read(MAX_UPLOAD + 1)
    if len(data) > MAX_UPLOAD:
        raise AppError(413, "audio_too_long", "That recording is too long.")
    suffix = Path(file.filename or "speech.m4a").suffix or ".m4a"
    return data, suffix


@router.post("/stt")
async def transcribe(
    profile: Profile, file: UploadFile, keyterms: str = Form(default="")
) -> dict[str, Any]:
    data, suffix = await read_upload(file)
    wav = await audio.to_wav16k(data, suffix)
    t = await stt.transcribe(wav, [k for k in keyterms.split("|") if k][:50])
    return {"original": t.original, "english": t.english, "language": t.language}
