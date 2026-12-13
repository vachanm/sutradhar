"""APScheduler wiring for the proactive jobs (CLAUDE.md §6.5)."""

import logging
from collections.abc import Awaitable, Callable
from datetime import UTC, datetime

from apscheduler.schedulers.asyncio import AsyncIOScheduler
from apscheduler.triggers.cron import CronTrigger

from app.agent.fmt import IST
from app.core.db import connection
from app.jobs import proactive

log = logging.getLogger(__name__)
_scheduler: AsyncIOScheduler | None = None


async def run(name: str, **kw: float) -> int:
    """Run one job now with its own connection. Returns how many things it did."""
    now = datetime.now(UTC)
    jobs: dict[str, Callable[..., Awaitable[int]]] = {
        "unsold_seats": lambda c: proactive.unsold_seats(c, now, **kw),
        "reminders": lambda c: proactive.show_reminders(c, now),
        "payment_followups": lambda c: proactive.payment_followups(c, now.astimezone(IST).date()),
        "weekly_summary": lambda c: proactive.weekly_summary(c, now),
    }
    async with connection() as conn:
        try:
            done = await jobs[name](conn)
        except Exception:
            log.exception("job %s failed", name)
            return 0
    if done:
        log.info("job %s: %s", name, done)
    return done


JOB_NAMES = ("unsold_seats", "reminders", "payment_followups", "weekly_summary")


def start() -> None:
    global _scheduler
    if _scheduler:
        return
    s = AsyncIOScheduler(timezone=IST)
    s.add_job(run, "interval", minutes=5, args=["unsold_seats"], id="unsold_seats")
    s.add_job(run, "interval", minutes=5, args=["reminders"], id="reminders")
    s.add_job(
        run, CronTrigger(hour=9, minute=30, timezone=IST), args=["payment_followups"], id="pay"
    )
    s.add_job(
        run,
        CronTrigger(day_of_week="mon", hour=8, minute=0, timezone=IST),
        args=["weekly_summary"],
        id="weekly",
    )
    s.start()
    _scheduler = s
    log.info("proactive jobs scheduled")


def stop() -> None:
    global _scheduler
    if _scheduler:
        _scheduler.shutdown(wait=False)
        _scheduler = None
