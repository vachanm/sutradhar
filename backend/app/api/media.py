"""Photo uploads to Supabase Storage (public 'media' bucket)."""

import uuid
from typing import Any

import httpx
from fastapi import APIRouter, UploadFile

from app.core.config import get_settings
from app.core.errors import AppError
from app.core.security import Artist

router = APIRouter(tags=["media"])

BUCKET = "media"
MAX_BYTES = 5 * 1024 * 1024
TYPES = {"image/jpeg": "jpg", "image/png": "png", "image/webp": "webp"}
_bucket_ready = False


async def _ensure_bucket(client: httpx.AsyncClient, base: str, headers: dict[str, str]) -> None:
    global _bucket_ready
    if _bucket_ready:
        return
    r = await client.get(f"{base}/storage/v1/bucket/{BUCKET}", headers=headers)
    if r.status_code != 200:
        r = await client.post(
            f"{base}/storage/v1/bucket",
            headers=headers,
            json={"id": BUCKET, "name": BUCKET, "public": True, "file_size_limit": MAX_BYTES},
        )
        if r.status_code not in (200, 201, 409):
            raise AppError(502, "upload_failed", "Could not save the photo. Try again.")
    _bucket_ready = True


@router.post("/media", status_code=201)
async def upload(file: UploadFile, artist: Artist) -> dict[str, Any]:
    ext = TYPES.get(file.content_type or "")
    if not ext:
        raise AppError(400, "bad_file_type", "Please choose a photo (JPG or PNG).")
    data = await file.read(MAX_BYTES + 1)
    if len(data) > MAX_BYTES:
        raise AppError(413, "file_too_big", "That photo is too large.")
    s = get_settings()
    base = s.supabase_url.rstrip("/")
    headers = {
        "apikey": s.supabase_service_role_key,
        "Authorization": f"Bearer {s.supabase_service_role_key}",
    }
    path = f"shows/{artist['artist_id']}/{uuid.uuid4().hex}.{ext}"
    try:
        async with httpx.AsyncClient(timeout=30) as client:
            await _ensure_bucket(client, base, headers)
            r = await client.post(
                f"{base}/storage/v1/object/{BUCKET}/{path}",
                headers={**headers, "Content-Type": file.content_type, "x-upsert": "false"},
                content=data,
            )
    except httpx.HTTPError as e:
        raise AppError(502, "upload_failed", "Could not save the photo. Try again.") from e
    if r.status_code not in (200, 201):
        raise AppError(502, "upload_failed", "Could not save the photo. Try again.")
    return {"url": f"{base}/storage/v1/object/public/{BUCKET}/{path}", "path": path}
