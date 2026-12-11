from functools import lru_cache
from typing import Literal

import httpx
from supabase import Client, create_client

from app.core.config import get_settings

SupabaseStatus = Literal["ok", "not_configured", "unreachable", "invalid_key"]


@lru_cache
def get_supabase() -> Client:
    """Server-side Supabase client (service role). Never expose this key to the app."""
    s = get_settings()
    if not s.supabase_configured:
        raise RuntimeError("Supabase is not configured: set SUPABASE_URL and keys in backend/.env")
    return create_client(s.supabase_url, s.supabase_service_role_key)


async def check_supabase(timeout: float = 4.0) -> SupabaseStatus:
    """Verify the project URL answers like Supabase and the service key is accepted.

    Never raises. 'unreachable' also covers a wrong URL (e.g. a dashboard link).
    """
    s = get_settings()
    if not s.supabase_configured:
        return "not_configured"
    base = s.supabase_url.rstrip("/")
    key = s.supabase_service_role_key
    try:
        async with httpx.AsyncClient(timeout=timeout) as client:
            auth = await client.get(f"{base}/auth/v1/health", headers={"apikey": key})
            if auth.status_code in (401, 403):
                return "invalid_key"
            if auth.status_code != 200 or "application/json" not in auth.headers.get(
                "content-type", ""
            ):
                return "unreachable"
            # Admin endpoint: only a valid service-role key gets 200.
            users = await client.get(
                f"{base}/auth/v1/admin/users",
                params={"per_page": 1},
                headers={"apikey": key, "Authorization": f"Bearer {key}"},
            )
        if users.status_code in (401, 403):
            return "invalid_key"
        return "ok" if users.status_code == 200 else "unreachable"
    except httpx.HTTPError:
        return "unreachable"
