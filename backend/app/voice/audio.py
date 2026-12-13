"""ffmpeg: whatever the phone recorded → 16 kHz mono 16-bit WAV, ≤ 29.5 s (Sarvam limit 30 s)."""

import asyncio
import tempfile
from pathlib import Path

from app.core.errors import AppError

MAX_SECONDS = 29.5


async def to_wav16k(data: bytes, suffix: str = ".m4a") -> bytes:
    if len(data) < 200:
        raise AppError(400, "no_speech", "I didn't hear anything. Try again.")
    with tempfile.TemporaryDirectory() as d:
        src = Path(d) / f"in{suffix if suffix.startswith('.') else '.' + suffix}"
        dst = Path(d) / "out.wav"
        src.write_bytes(data)
        proc = await asyncio.create_subprocess_exec(
            "ffmpeg", "-y", "-loglevel", "error", "-i", str(src),
            "-ac", "1", "-ar", "16000", "-sample_fmt", "s16", "-t", str(MAX_SECONDS), str(dst),
            stdout=asyncio.subprocess.PIPE, stderr=asyncio.subprocess.PIPE,
        )  # fmt: skip
        _, err = await proc.communicate()
        if proc.returncode != 0 or not dst.exists():
            raise AppError(400, "bad_audio", "I couldn't read that recording. Try again.")
        wav = dst.read_bytes()
    # 16 kHz × 2 bytes = 32 kB/s; under ~0.3 s is almost certainly an accidental tap.
    if len(wav) < 44 + 32_000 * 0.3:
        raise AppError(400, "no_speech", "I didn't hear anything. Try again.")
    return wav
