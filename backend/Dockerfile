# Sutradhar API for Render (or any Docker host). Build context = repo root:
#   docker build -f backend/Dockerfile .
FROM python:3.13-slim

# ffmpeg converts voice notes to 16 kHz WAV for Sarvam speech-to-text.
RUN apt-get update && apt-get install -y --no-install-recommends ffmpeg \
    && rm -rf /var/lib/apt/lists/*
COPY --from=ghcr.io/astral-sh/uv:latest /uv /usr/local/bin/uv

WORKDIR /srv/backend
ENV UV_COMPILE_BYTECODE=1 UV_LINK_MODE=copy PYTHONUNBUFFERED=1
COPY backend/pyproject.toml backend/uv.lock ./
RUN uv sync --frozen --no-dev --no-install-project

COPY backend/ ./
# The demo seed (POST /dev/reset) lives next to the backend, as in the repo.
COPY supabase/seed.sql /srv/supabase/seed.sql
RUN uv sync --frozen --no-dev

ENV APP_ENV=production PORT=8000
EXPOSE 8000
# --proxy-headers: Render terminates HTTPS, so payment callback URLs stay https.
CMD ["sh", "-c", ".venv/bin/uvicorn app.main:app --host 0.0.0.0 --port ${PORT} --proxy-headers --forwarded-allow-ips='*'"]
