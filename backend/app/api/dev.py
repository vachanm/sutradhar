"""Demo-only endpoints (DEMO_MODE=true). Hidden behind a long-press in the app."""

from typing import Any

from fastapi import APIRouter

from app.core.config import get_settings
from app.core.db import run_sql_file
from app.core.errors import AppError
from app.core.security import Conn

router = APIRouter(prefix="/dev", tags=["demo"])


def _require_demo() -> None:
    if not get_settings().demo_mode:
        raise AppError(404, "not_found", "Not found.")


@router.post("/reset")
async def demo_reset() -> dict[str, Any]:
    """Restore the seed state before each demo run."""
    _require_demo()
    await run_sql_file(str(get_settings().seed_path))
    return {"ok": True, "message": "Demo data restored."}


@router.get("/demo-accounts")
async def demo_accounts(conn: Conn) -> list[dict[str, Any]]:
    """Seeded demo phones, for the TEST MODE sign-in helper."""
    _require_demo()
    cur = await conn.execute(
        """select p.phone, p.name, p.role, p.language, a.troupe_name
           from public.profiles p left join public.artists a on a.profile_id = p.id
           where p.is_demo and p.phone not like '+9190000009%%' and p.role <> 'helper'
           order by p.phone <> '+919000000101', p.phone <> '+919000000001',
                    p.phone <> '+919000000201', p.role, p.phone"""
    )
    return await cur.fetchall()


@router.post("/jobs/{name}")
async def run_job(name: str, window_h: float = 12) -> dict[str, Any]:
    """Run a proactive job now (demo + testing). `window_h` widens the unsold-seats look-ahead
    so the demo works at any time of day."""
    _require_demo()
    from app.jobs import scheduler

    if name not in scheduler.JOB_NAMES:
        raise AppError(404, "not_found", "No such job.")
    kw = {"window_h": window_h} if name == "unsold_seats" else {}
    return {"job": name, "done": await scheduler.run(name, **kw)}
