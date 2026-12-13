from collections.abc import AsyncIterator
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.api import (
    agent,
    art_forms,
    artist,
    auth,
    bookings,
    dev,
    extras,
    guides,
    health,
    media,
    notifications,
    private,
    saved,
    shows,
    tickets,
    venues,
    voice,
)
from app.core.config import get_settings
from app.core.db import close_pool, open_pool
from app.core.errors import install_error_handlers
from app.jobs import scheduler


@asynccontextmanager
async def lifespan(_: FastAPI) -> AsyncIterator[None]:
    await open_pool()
    if get_settings().jobs_enabled:
        scheduler.start()
    yield
    scheduler.stop()
    await close_pool()


def create_app() -> FastAPI:
    settings = get_settings()
    app = FastAPI(title="Sutradhar API", version=settings.version, lifespan=lifespan)
    # Native apps don't need CORS; this is for Expo web during development.
    app.add_middleware(
        CORSMiddleware,
        allow_origins=["*"] if settings.app_env == "development" else [],
        allow_methods=["*"],
        allow_headers=["*"],
    )
    install_error_handlers(app)
    for r in (
        health,
        auth,
        art_forms,
        shows,
        venues,
        bookings,
        tickets,
        guides,
        saved,
        artist,
        media,
        notifications,
        private,
        extras,
        agent,
        voice,
        dev,
    ):
        app.include_router(r.router)
    return app


app = create_app()
