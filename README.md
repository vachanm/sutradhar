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

**2. Database** (one time, and whenever `supabase/migrations` changes). Needs `DATABASE_URL` in `backend/.env` (Supabase → Connect → Session pooler):

```bash
supabase db push --db-url "$(grep '^DATABASE_URL=' backend/.env | cut -d= -f2-)"
cd backend && uv run python -m app.db seed     # restore demo data (also: POST /dev/reset)
```

**3. Backend** (terminal 1):

```bash
cd backend
uv sync
uv run uvicorn app.main:app --reload --host 0.0.0.0 --port 8000
```

Check it: <http://localhost:8000/health>. API docs: <http://localhost:8000/docs>.

**4. App** (terminal 2):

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
| Phone OTP | No SMS is sent; the backend accepts demo code `123456` (still rate-limited, 5 tries) | `DEMO_OTP=true` (backend) |
| Ticket payments | `POST /bookings/{id}/pay/mock` marks the payment paid; Razorpay test mode arrives in Phase 3 | always TEST MODE |
| Refunds | Cancelling a show or a ticket marks payments `refunded`; no money moves | always TEST MODE |
| Demo data | Fictional troupes, venues, people and phone numbers (`+91 90000 00xxx`); `POST /dev/reset` restores them | `DEMO_MODE=true` (backend) |

## Demo accounts (TEST MODE)

Sign in with any of these and code `123456` (they're also listed as chips on the sign-in screen):

| Phone | Who |
|---|---|
| 90000 00101 | Demo tourist (customer) |
| 90000 00001 | Rajan Gurukkal, Mazhavil Kalari Sangham, Munnar (artist; the demo artist) |
| 90000 00201 | Anita Joseph, Hillview Public School (organiser with the Republic Day request) |
| 90000 00202 | Rohan Mathew, Tea Valley Resorts (organiser with the unpaid balance) |
| 90000 00301–305 | Guides (Munnar, Kochi, Udupi, Mysuru) |
| 90000 00401 | Anjali, Kala Mitra helper |

Any other Indian mobile number also works and creates a new customer account.

## Architecture notes

- **Auth**: phone + OTP handled by the backend, which issues its own signed session token (`APP_JWT_SECRET`). Supabase is used for Postgres (+ PostGIS) and, later, Storage.
- **Security**: every table has row-level security on with no public policies, so the anon key in the APK can't read data. The app talks only to the FastAPI backend.
- **API docs**: run the backend and open <http://localhost:8000/docs>.

## Secrets

This repo is public. Keys live only in `app/.env` and `backend/.env`, which are git-ignored. Only `EXPO_PUBLIC_*` values reach the app, so never put a secret key there.
