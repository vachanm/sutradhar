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
| Phone OTP | No SMS is sent; the backend accepts demo code `123456` (still rate-limited, 5 tries). Same for signing contracts | `DEMO_OTP=true` (backend) |
| Contract payments | Advance and balance of private bookings use the same Razorpay TEST links / in-app test payment; refunds on cancellation are simulated | always TEST MODE |
| Ticket payments | **Razorpay TEST mode** payment links (test keys only — the backend refuses `rzp_live_` keys), opened in an in-app browser; signature verified on return. Fallback: in-app test payment (`POST /bookings/{id}/pay/mock`) | `RAZORPAY_KEY_ID/SECRET` (backend) |
| Refunds | Razorpay-paid tickets are refunded through Razorpay's test API; others are marked `refunded`. No real money moves | always TEST MODE |
| Location | Tourists can pick a demo place (Munnar, Kochi, Udupi, Mysuru) instead of GPS, so the Munnar demo works anywhere | in-app |
| Payouts | Artist payouts and troupe splits are recorded as TEST MODE payouts; no bank transfer happens | always TEST MODE |
| Push notifications | In **Expo Go** the app polls `/notifications` every 20 s and shows new alerts as local phone notifications (remote push needs a development build on Android since SDK 53). In a development/APK build with Firebase credentials, the backend sends real Expo push | automatic |
| Proactive jobs | Run on a timer by the backend; Developer tools → *Proactive agent* (or `POST /dev/jobs/{name}?window_h=12`) runs one now so the demo works at any time of day | `JOBS_ENABLED` (backend) |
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

## Voice agent ("Talk to Sutradhar")

Real, not simulated: speech-to-text, the assistant and text-to-speech all call **Sarvam AI** (key `SARVAM_API_KEY` in `backend/.env`; the backend also needs `ffmpeg` installed).

- **Pipeline**: the app records m4a → `POST /agent/voice` → ffmpeg converts it to 16 kHz mono WAV → Sarvam `saaras:v4` (transcribe + translate in parallel, with the artist's venue and troupe names as key terms) → the agent → Sarvam `bulbul:v4-flash` speaks the reply (mp3s are cached in `backend/.cache/tts`).
- **LLM**: `LLM_PROVIDER=sarvam` (default, `sarvam-105b-conversations` with a fallback model) or `LLM_PROVIDER=anthropic` (Claude, needs `ANTHROPIC_API_KEY`; not tested yet).
- **Approval gates**: tools that publish, cancel, discount, pay out or change the profile only create a *pending action*. Nothing happens until the artist says or taps **Yes**. Yes/no is matched against a fixed word list in all 11 languages ("haan", "ഹാ", "ಹೌದು"…), not left to the LLM. Every proposal and decision is written to `audit_log` with a timestamp.
- **Memory**: the agent remembers each artist's usual venue, show time, seats and price (`agent_memory`).
- **Read aloud**: the speaker button on artist screens sends that screen's summary to `POST /voice/tts`.
- **Voice-filled forms**: "Say it instead" on Host a show and "Answer by voice" in artist sign-up use `POST /agent/extract-voice`; the artist always checks the filled form before saving.

## Proactive agent (Phase 6)

The backend runs these with APScheduler (`app/jobs/`); each is idempotent, so a message is never sent twice.

| Job | When | What happens |
|---|---|---|
| Unsold seats | every 5 min | Shows starting within 2 h with < 70% sold → the artist is asked (one show at a time) to offer a deal, e.g. ₹400 → ₹300. Nothing changes until they say or tap **yes**; then customers whose phone is browsing within 60 km get "Last-minute deal near you". |
| Reminders | every 5 min | Artist 24 h and 2 h before their show; customers 1 h before. |
| Payment follow-up | daily 9:30 IST | Unpaid balances on private bookings: organiser reminded on day 3, 7 and 14; day 14 also tells the artist. |
| Weekly summary | Mondays 8:00 IST | Spoken earnings + bookings recap for each artist. |
| Events | instantly | Booking confirmed (customer + artist), show cancelled (refund + a similar show to try). |

Every notification is stored in the reader's language (Sarvam translate) and has a play button that reads it aloud.

## Private bookings and contracts (Phase 7)

1. **Organiser** (customer side → Profile → *Book a private show*, or the Explore banner): event, art form (or any), date and time, audience, budget, place — by form or voice. The request goes to matching troupes (same art form, place within their travel radius).
2. **Artist** (Home card or More → *Booking requests*): **Accept** at the organiser's budget (that is a deal: a contract is drafted at once), **ask a different fee** (the organiser accepts or not), or **decline** — by tap or by voice ("accept the school request").
3. **Contract**: a one-page agreement (who, what, when, where, fee, advance %, balance due, cancellation terms), read aloud in the artist's language. The artist signs with **Yes + a one-time code** (TEST MODE: `123456`), then the organiser signs. The PDF opens through a private link that expires in an hour.
4. **Advance** (30% by default) and later the **balance** are paid in TEST MODE (Razorpay test link, or the in-app test payment). Unpaid balances get reminders on day 3, 7 and 14 after the event; day 14 also tells the artist. The trail shows on both sides.
5. **Recovery**: if the artists cancel, any advance is refunded (TEST MODE) and the organiser is offered up to three similar troupes to invite instead.

## Experience extras (Phase 8)

- **Story mode**: Event page or ticket → *Listen to the story*. Sections are spoken by Sarvam TTS (cached) in any of the 11 languages; Kalaripayattu has team-written English, Hindi and Malayalam, other languages are translated by Sarvam once, stored, and labelled *Auto-translated*. Background playback and lock-screen controls work in the installed app (Expo Go may pause audio in the background).
- **After the show** (ticket screen once the show has started): stars + review, **tip the artists** (Razorpay TEST link with UPI, or the in-app test payment; the artist gets "₹200 tip received" with play-aloud), follow the troupe.
- **Guides**: Explore → Guides near you → *See all*: filter by language/area, open a guide, pick a slot, pay (TEST MODE); the booking shows in Tickets. Guides (demo phones 90000 00301–305) land on **Guide home**: bookings, free slots (add/remove), rates, languages, areas, meeting points.
- **Referral partners**: drivers, hotels and homestays have a QR (Developer tools shows them with earnings). On the booking screen *Scan QR* applies their code; a confirmed booking records their declared fee (cancelled if refunded).
- **Open split** on checkout: what goes to the artists, the village fund and the platform.
- **Report a show**: flag icon on the event page; three different reports hide the show until it is reviewed in Developer tools (dismiss, or remove = cancel + refunds).
- Kala Mitra helper mode was dropped by the team.

## Hosting the backend (Render, free plan)

`render.yaml` + `backend/Dockerfile` (Python 3.13, ffmpeg, the demo seed baked in). Render → **New → Blueprint** → this repo; enter the secret values (same names as `backend/.env.example`) in the Render dashboard — never in git. The free plan sleeps after 15 minutes without traffic and takes ~1 minute to wake; the app shows "Waking up the server…" and retries reads. A free uptime monitor hitting `/health` every 5 minutes keeps it awake (within Render's monthly free hours).

## Android APK (EAS Build)

- `app/eas.json`: profile **preview** builds an installable APK (`buildType: apk`, internal distribution). `EXPO_PUBLIC_API_URL` (the public Render URL) is set there — it is not a secret.
- `app/app.config.js` adds the `react-native-maps` plugin with `GOOGLE_MAPS_ANDROID_API_KEY` from an **EAS environment variable** (`eas env:create … --visibility sensitive`), so the key never enters git.
- Build: `cd app && npx eas-cli@latest build --profile preview --platform android` → EAS prints a download link / QR to install the APK.
- Real push notifications (Firebase) are not set up yet: the APK shows alerts in-app while open, like Expo Go.

## Offline and slow networks

Reads retry with backoff; the last data you saw is kept on the phone for a day; a status pill shows "offline" or "waking up the server". Low-risk changes made offline (save a show, follow, review, mark notifications read) are sent automatically when the phone is back online; payments and approvals never queue. The door scanner and voice recordings already work offline (Phases 4–5).

## Razorpay test payments

Use Razorpay's test details on the checkout page: card `4111 1111 1111 1111`, any future expiry, any CVV (then tap **Success** on the test bank page), or UPI ID `success@razorpay`.

## Maps

`react-native-maps` works in Expo Go with no key. The standalone APK (Phase 9) needs a Google Maps Android API key in the `react-native-maps` config plugin (`androidGoogleMapsApiKey`, via `app.config.js` + env var).

## Architecture notes

- **Auth**: phone + OTP handled by the backend, which issues its own signed session token (`APP_JWT_SECRET`). Supabase is used for Postgres (+ PostGIS) and, later, Storage.
- **Security**: every table has row-level security on with no public policies, so the anon key in the APK can't read data. The app talks only to the FastAPI backend.
- **API docs**: run the backend and open <http://localhost:8000/docs>.

## Secrets

This repo is public. Keys live only in `app/.env` and `backend/.env`, which are git-ignored. Only `EXPO_PUBLIC_*` values reach the app, so never put a secret key there.
