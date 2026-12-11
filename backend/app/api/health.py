from typing import Literal

from fastapi import APIRouter
from pydantic import BaseModel

from app.core.config import get_settings
from app.core.supabase import SupabaseStatus, check_supabase

router = APIRouter(tags=["health"])


class Health(BaseModel):
    status: Literal["ok"]
    service: str
    version: str
    supabase: SupabaseStatus


@router.get("/health", response_model=Health)
async def health() -> Health:
    return Health(
        status="ok",
        service="sutradhar-backend",
        version=get_settings().version,
        supabase=await check_supabase(),
    )
