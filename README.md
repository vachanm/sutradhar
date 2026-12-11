# Sutradhar

Connecting India's folk artists with the people who want to watch and book them.
Built for **Tech4Bharat 2026** (Problem 7.2, Agentic AI). See [CLAUDE.md](CLAUDE.md) for the full brief.

```
app/        Expo (React Native, TypeScript, expo-router) — Android first
backend/    FastAPI (Python 3.11+, managed with uv)
supabase/   Supabase CLI config, migrations, seed
docs/       build guide, architecture, demo script
```

## Run it (development)

You need Node (LTS recommended), Python 3.11+, [uv](https://docs.astral.sh/uv/), and **Expo Go** on an Android phone on the same Wi-Fi as the laptop.

**1. Environment files** (one time). Copy the examples and fill in values. Both `.env` files are git-ignored.

```bash
cp backend/.env.example backend/.env
cp app/.env.example app/.env
```

**2. Backend** (terminal 1):

```bash
cd backend
uv sync
uv run uvicorn app.main:app --reload --host 0.0.0.0 --port 8000
```

Check it: <http://localhost:8000/health>. API docs: <http://localhost:8000/docs>.

**3. App** (terminal 2):

```bash
cd app
npm install
npx expo start
```

Scan the QR code with Expo Go. In development the app finds the backend on your laptop's LAN IP, port 8000. If your network blocks this, run `npx expo start --tunnel` and set `EXPO_PUBLIC_API_URL` in `app/.env` to a public URL for the backend (for example, from ngrok).

## Checks

```bash
# app
cd app && npm run lint && npm run typecheck && npm run format:check
# backend
cd backend && uv run ruff check . && uv run ruff format --check . && uv run pytest
```

## Simulations (TEST MODE)

Hackathon rules allow sandboxed integrations if they are clearly labelled. Every simulated item below shows a visible `TEST MODE` label in the app.

| What | How it is simulated | Switch |
|---|---|---|
| Phone OTP | Demo OTP `123456` accepted | `DEMO_OTP=true` (backend) |
| Payments, tips, advances, payouts | Razorpay test mode, with an in-app mock fallback | _Phase 3_ |

## Secrets

This repo is public. Keys live only in `app/.env` and `backend/.env`, which are git-ignored. Only `EXPO_PUBLIC_*` values reach the app, so never put a secret key there.
