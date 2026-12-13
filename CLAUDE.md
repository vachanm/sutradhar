# Sutradhar — Project Brief for Claude Code

> Read this whole file and `docs/build-guide.md` before doing anything. This file is the single source of truth for the product, design, architecture and build order. `docs/build-guide.md` is the session protocol: the human builds alone and mostly just types **`next phase`**. You find the next unticked phase in §14, build it, and stop only when you need the human — using the 🙋 YOUR TURN format from the build guide with exact steps. When something here conflicts with a casual instruction, ask before deviating.

## 1. What we are building

**Sutradhar** is a mobile app (Android first, iOS compatible) that connects India's folk artists with the people who want to watch and book them. It is for the **Tech4Bharat 2026 hackathon** (Problem 7.2: folk artists, performers and heritage hosts cannot get regular, paid bookings). Category: **Agentic AI**. Grand finale: **27 December 2026, Bengaluru** — we must demo a working prototype.

In Indian folk theatre, the *sutradhar* is the one who runs the show. Our app does that job for the artist.

**One app, two modes** (chosen at sign-up, switchable in settings):

1. **Customer mode** — tourists, schools, companies, event managers discover shows, book tickets, book local guides, request private performances.
2. **Artist mode** — folk performers, craft demonstrators, guides and heritage hosts host shows, manage bookings, get paid. Includes a **voice agent** they talk to in their own language.

There is **no WhatsApp**. Everything happens inside the app. The artist-side voice agent replaces WhatsApp.

### The field story (use it in copy, seed data and the demo)
On 27 September 2026 our team watched a Kalaripayattu show at a small traditional arts theatre in Anachal, Munnar, Kerala. We found it only because our taxi driver mentioned it. No online listing or booking, a ₹400 paper ticket, cash, non-refundable. We don't speak Malayalam, so nobody explained what we were watching. There was no way to tip or meet the performers. The show was excellent, but the hall was only about 60% full. Every feature on the customer side answers one of these gaps.

### The core insight
Tourists want these shows. Artists want these tourists. Today the only link between them is a taxi driver.

## 2. Hackathon rules that shape the build

- **Agentic AI**: the system pursues a goal over many steps for the user — plans, acts in external systems through tools, keeps memory of each case, recovers from failures, and **asks for human approval before any action involving money, legal commitments, or personal data**. It must act, not just answer.
- Users may speak several languages, often mixed, with limited literacy, on **entry-level Android phones with unreliable connectivity**. Must be **voice-first and vernacular**, with an **assisted path through a JanAI Café** (village AI centres run by the organiser, JanAI).
- **Sandboxed or simulated integrations are allowed if clearly labelled.** Payments run in test mode; OTP may be simulated. Show a visible `TEST MODE` label wherever money or OTP is simulated.
- Judging: technical (architecture, AI quality, working prototype, innovation) + entrepreneurial (problem relevance, market, business model, scalability, job creation).

## 3. Users

| Role | Who | Mode |
|---|---|---|
| Tourist / traveller | Domestic and foreign visitors, often don't speak the local language | Customer |
| Organiser | Schools, colleges, corporate event teams, event managers, tour operators | Customer (private booking flow) |
| Artist | Folk performer or troupe leader (e.g. Kalaripayattu, Kathakali, Mohiniyattam, Yakshagana, Dollu Kunitha), craft demonstrator | Artist |
| Guide | Local guide offering walks/experiences, by language | Artist (role = guide) |
| Kala Mitra | Trained local youth at a JanAI Café who helps artists set up and use the app (helper, **not** a performer) | Artist mode → Helper sub-mode |

## 4. Artist accessibility — TOP PRIORITY

We removed WhatsApp, so the app itself must be usable by a 50-year-old troupe leader who reads little and has a ₹8,000 Android phone. Treat these as hard requirements, not polish:

1. **Voice first everywhere.** Every artist screen has the 🎤 "Talk to Sutradhar" button. Anything you can do by tapping, you can do by speaking.
2. **Every screen can be read aloud.** A speaker icon in the header reads the screen's key content in the artist's language (Sarvam TTS, cached).
3. **Every form can be filled by voice.** Speaking fills the fields; the artist reviews a visual summary and confirms.
4. **Local language UI** in 11 languages — English, Hindi, Bengali, Marathi, Tamil, Telugu, Kannada, Malayalam, Gujarati, Punjabi, Odia: exactly the set Sarvam supports end to end (speech-to-text *and* text-to-speech), so every UI language can also be spoken and heard (list in `app/src/lib/languages.ts`). Language chosen on first launch with a spoken greeting. All UI strings through i18n; no hard-coded English in artist screens. New non-English strings need a native-speaker check before each phase is ticked (`npm run check:i18n` checks no keys are missing).
5. **Icons + short words, never text walls.** Every action button has an icon and a 1–3 word label. Numbers shown big.
6. **Big touch targets**: minimum 56dp height, 16dp spacing. Primary actions full-width at the bottom (thumb zone).
7. **Confirmations are explicit and large**: a full-width "ಹೌದು / ഹാ / हाँ / Yes" button plus a voice "haan". Destructive or money actions always show a summary card first.
8. **Undo** for 10 seconds after publishing or cancelling anything.
9. **Low-end phones**: target smooth on 3GB RAM Android. Compress images/videos before upload, lazy-load lists, avoid heavy blur effects, keep the APK small.
10. **Unreliable network**: queue actions offline (show "will send when online"), retry with backoff, cache last-known data. Voice recordings saved locally until upload succeeds.
11. **No passwords.** Phone number + OTP only.
12. **Errors are spoken and friendly**, in the artist's language, with one clear next step. Never show stack traces or codes.
13. ~~**Helper mode (Kala Mitra)**~~ — **dropped by the team on 13 Dec 2026** (not built). Artists use the voice agent themselves; the assisted path is described in the pitch, not in the app.

## 5. Features

### 5.1 Customer mode
- **Onboarding**: language picker, location permission (explain why), optional interests (dance, martial arts, theatre, crafts, music, walks).
- **Home — "Tonight near you"**: list of upcoming shows/experiences sorted by time and distance; sections for *Tonight*, *This weekend*, *Last-minute deals*, *Guides near you*. **List ⇄ Map toggle**.
- **Map view**: react-native-maps with custom folk-styled markers (art-form icon in a brass circle), cluster nearby markers, bottom sheet preview on tap.
- **Filters**: date (tonight / weekend / pick date), art form, distance, price, language of story guide, family-friendly.
- **Search** with text and voice.
- **Event detail**: hero photo/video (30s preview), title, art form, troupe, verified badge, rating and reviews, date/time, venue with mini-map and directions, **seats left** (live), price, **AI-written description translated into the user's language**, "What you'll see" (story sections), duration, accessibility notes, **open split** ("₹X of every ticket goes to the artists, ₹Y to the village fund").
- **Booking**: choose quantity/seats, optional **add a local guide**, optional bundle (e.g. show + guide + homestay dinner), apply referral code, price breakdown, pay.
- **Payment**: Razorpay **test mode** via a payment link opened in an in-app browser, returning to the app; fallback to an in-app mock payment screen. `TEST MODE` badge visible.
- **My tickets (wallet)**: ticket card styled like a folk paper ticket (perforated edge, serial number, stamp), QR code, add to calendar, directions, countdown, cancel/refund per policy.
- **Story mode**: an audio guide for the art form and the specific show, in the user's language, split into sections (history, what to watch for, each sequence). Plays in background with lock-screen controls; transcript view. Available before and during the show.
- **After the show**: rate, review, **tip the artists** (UPI, test mode), follow the troupe.
- **Report a show** (team addition, 13 Dec 2026): anyone can report a scam / fake show with a reason; three different reports hide it until it is reviewed (dismiss or remove with refunds).
- **Guides**: browse by language spoken, area, rating, price per hour/day; guide profile; book a slot.
- **Private booking request** (organisers): form or voice — event type, date, audience size, budget, location, art form. Request goes to matching artists via their agent; customer receives quotes, accepts one, signs a simple contract, pays advance (test mode).
- **Last-minute deals**: discounted unsold seats (only when the artist approved the discount).
- **Referral partners**: drivers, hotels, homestays have a referral code/QR; bookings via it pay them a declared referral fee. Customer can scan a partner QR.
- **Notifications**: booking confirmed, show in 1 hour, show cancelled, deal near you, quote received.
- **Profile**: language, saved shows, past tickets, payment history.

### 5.2 Artist mode
- **Onboarding (voice-led)**: the agent asks questions aloud — name, art form, troupe size, home location, how far they travel, usual fee, languages — and fills the profile. Record/upload a 2-minute portfolio video. Voice consent recorded and stored.
- **Home dashboard**: today's/next show card with **seats-sold ring**, earnings this week, pending approvals from the agent (cards with Yes/No), new booking requests, big 🎤 button.
- **Host a show** (form or voice): art form, title, date/time, duration, venue, seats, ticket price, photos/video, description (agent writes it from a voice note and translates it), story-guide sections. Draft → preview as customers will see it → publish (confirmation required).
- **Venue picker**: list + map of venues (theatres, halls, homestays, temples' public grounds, schools); add a new venue by dropping a pin; venue capacity pre-fills seats.
- **Fair price suggestion** before setting price: troupe members × day rate + travel + rehearsal + costume/food, plus the range from similar past shows. Artist decides.
- **Show detail (artist view)**: live seats sold, revenue, booking list, edit, cancel (with refunds), **scan tickets** at the door (expo-camera QR scanner, offline-capable validation against a downloaded ticket list).
- **Requests inbox**: private booking requests with accept / decline / counter-offer (voice or tap).
- **Contracts**: auto-generated simple booking agreement (who, what, when, where, fee, advance %, balance due date, cancellation terms). Read aloud in the artist's language; artist confirms with "Yes" + OTP. PDF stored and shareable.
- **Calendar & availability**: mark free/busy by voice ("free all weekend except Sunday morning"); festival-season hints.
- **Earnings & payouts**: per show, per week; payout status; **troupe split** (define members and shares; payout divided automatically, test mode).
- **Profile / portfolio**: what customers see — video, story of the art form, past shows, reviews, verified badge status.
- **Notifications with voice**: each agent alert has a play button that speaks it in the artist's language.
- **Guide sub-role**: guides manage availability, languages, rates, meeting points, and booked slots instead of shows.
- ~~Helper mode (Kala Mitra)~~ — dropped by the team (13 Dec 2026).

### 5.3 The voice agent ("Talk to Sutradhar")
- Push-to-talk big mic button (hold or tap-to-start/tap-to-stop), with listening → thinking → speaking states.
- Shows the **transcript** of what it understood (so the artist can catch mistakes), then a spoken reply plus **visual cards** (e.g. a filled show draft, a booking summary).
- Multi-turn conversation with memory of the current task and long-term memory per artist (preferences, usual venues, usual prices, past decisions).
- Code-mixed speech must work ("Saturday ആറു മണിക്ക് show വേണം, 50 seats").

## 6. Agent design

### 6.1 Goal
For each artist: **regular, fairly priced, fully paid bookings**, with the artist approving every important decision.

### 6.2 Loop
`artist voice/text or system event → understand (STT + LLM) → plan → call tools → if a tool needs approval, create a pending action and ask → act after approval → report back (text + TTS + cards) → write memory`.

### 6.3 Tools (backend functions the LLM can call)
Read tools (no approval): `get_dashboard`, `list_shows`, `get_show_stats`, `list_bookings`, `list_requests`, `get_earnings`, `list_venues`, `get_calendar`, `suggest_price`, `draft_show_description`, `translate_text`.
Write tools (**need approval** — create a `pending_action` and wait for the artist's yes): `create_show` (draft is free; `publish_show` needs approval), `update_show`, `cancel_show`, `offer_discount`, `accept_request`, `decline_request`, `send_counter_offer`, `create_contract`, `confirm_contract`, `request_payout`, `set_troupe_split`, `update_profile`.
Low-risk write tools (no approval, but logged): `set_availability`, `save_draft`, `send_payment_reminder` (reminders follow the contract terms the artist already approved).

### 6.4 Approval gates (non-negotiable)
Anything that publishes, spends, discounts, commits the artist legally, or shares personal data → a **pending action card** with a plain-language summary, read aloud, and big Yes/No. Contracts additionally require OTP. Never act on money/legal without an explicit yes stored with timestamp.

### 6.5 Proactive behaviours (scheduled jobs)
- **Unsold seats**: 2 hours before a show with < 70% sold, propose a last-minute discount to the artist; if approved, publish the deal and notify nearby customers.
- **Payment follow-up** on private bookings: reminders to the organiser on day 3, 7 and 14 after the event; escalate to the artist on day 14.
- **New booking / request**: notify artist with voice.
- **Show reminders**: artist 24h and 2h before; customers 1h before.
- **Weekly summary**: spoken earnings and bookings recap every Monday morning.
- **Recovery**: if an artist cancels, propose refunds or a substitute troupe of the same art form to affected organisers (organiser must accept).

### 6.6 LLM provider
Keep the LLM behind a small provider interface (`llm.py`) so we can switch with one env var:
- `LLM_PROVIDER=sarvam` → Sarvam chat model (`sarvam-105b`; check current model names in Sarvam docs).
- `LLM_PROVIDER=anthropic` → Claude API (needs a separate API key; the Claude.ai subscription does not include API access).
Test tool-calling reliability with both early (Phase 5) and pick the more reliable one.

### 6.7 Voice pipeline
`app records (expo-audio, AAC/m4a) → upload → backend converts with ffmpeg to 16kHz mono WAV → Sarvam speech-to-text (saaras:v4 is current as of Dec 2026 — verify in docs; use mode="translate" when an English version is useful for the agent, and also keep the original-language transcript) → agent → reply text in the artist's language → Sarvam text-to-speech (Bulbul; bulbul:v4-flash is current) → audio file URL → app plays it`.
- Always verify request/response formats against the live Sarvam docs (the Sarvam docs MCP server is connected — use it) instead of guessing.
- Cache TTS for repeated phrases (UI read-aloud, common confirmations).
- Target < 4s from end of speech to start of reply on 4G. Show progress states so waits feel short.

## 7. Design system — "folk, warm, crafted" (revamped 13 Dec 2026)

The palette stays warm (paper, ink, vermilion, turmeric), but the layout now follows the big Indian booking apps (District, BookMyShow): photo-first cards, bold sans-serif type, clean white surfaces, a location + search header, poster carousels, and a sticky price/CTA bar. The folk character comes from our logo, our photos and the colours, not from ornaments on every screen. Avoid template-looking patterns: no dark header blocks with patterns, no tiny uppercase eyebrow above every title, no icon on every customer button.

**Logo**: the team's drum emblem + "Sutradhar" wordmark (`app/assets/brand/`: `mark`, `lockup`, `wordmark`, each with a `-light` version for photos/dark). Use the `Logo` component. App icon, adaptive icon and splash are generated from it (paper background).

### 7.1 Colour tokens
```
ink          #1F1612   // primary dark (headers, dark sections, text on light)
paper        #FAF6F0   // page background (lighter since the revamp)
sand         #F2EADD   // filled inputs, chips, secondary buttons
card         #FFFFFF   // cards, sheets, headers
vermilion    #C0391A   // primary accent: CTAs, active states, eyebrows
turmeric     #E9A23B   // secondary accent: highlights on dark, badges, ratings
brass        #B8862B   // ornament lines, verified shield
body         #5A4A3F   // body text on light
muted        #8A7666   // captions on light
onDark       #D9CBB8   // body text on ink
hairline     #ECE3D6   // dividers
success      #2E7D4F
error        #B3261E
```
Rules: body text ≥ 4.5:1 contrast. Dark text on turmeric. Never rely on colour alone for status — add a word or icon. Provide a dark theme later only if time allows; the light paper theme is the default.

### 7.2 Typography
- One family: **DM Sans** — ExtraBold 800 for display/headings (tight negative letter-spacing), Bold for titles and buttons, Regular/Medium for body. (Fraunces was dropped in the revamp.)
- Indic scripts: **Noto Sans** Devanagari, Bengali, Gurmukhi, Gujarati, Oriya, Tamil, Telugu, Kannada, Malayalam (DM Sans has no Indic glyphs). The `Text` component picks the font from the script actually in the string (so code-mixed text works); the user's script loads before the splash hides and the rest load in the background.
- Load via `@expo-google-fonts/*`.
- Scale (sp): 30 display / 24 h1 / 19 h2 / 17 title / 16 body / 14 caption, the same on artist and customer sides (team decision, 11 Dec 2026: no larger type in artist mode; artist mode keeps the bigger 56dp+ touch targets). Respect system font scaling.

### 7.3 Folk motifs (all original SVG, drawn in code — use sparingly since the revamp)
- **Kolam dot grid**: a faint dot-and-loop pattern used as a subtle background texture on hero areas.
- **Temple border**: a repeating arch/zigzag band used as section dividers and at the top of the ticket.
- **Brass shield badge**: circular studded shield (a nod to the Kalaripayattu shields) for the *Verified* badge.
- **Lamp (deepam)**: used for loading and empty states (flame flicker).
- **Fire ring**: the mic button's listening animation is concentric rings that pulse outward like the fire rings in a Kalaripayattu show.
- **Paper ticket**: ticket cards with perforated edge, serial number and a rubber-stamp date, echoing our real ₹400 paper ticket.
All motifs must be our own original drawings. Do not copy existing artworks, logos, or brand marks.

### 7.4 Components (build once in `/app/src/components/ui`)
Button (solid vermilion primary, sand tonal secondary, outline, ghost, ink; 50dp / 56dp artist; leading icons shown in artist mode — icon + short word, §4.5 — and only on request in customer mode), Logo, Scrim (photo gradient), EventCard (feature / poster / row variants), IconButton, Card, EventCard, ArtistCard, GuideCard, TicketCard, SeatsRing, PriceBreakdown, OpenSplitBar, Badge (verified, test mode, deal), Chip (filters), BottomSheet, MapMarker, MicButton (fire-ring animation), ConfirmActionCard (agent approvals), ReadAloudButton, LanguagePicker, EmptyState (lamp), Skeleton (warm shimmer), Toast/Undo bar, StoryPlayer, QRScannerView, SectionHeader (eyebrow + Fraunces title + temple border).

### 7.5 Motion and feel
- `react-native-reanimated` + `react-native-gesture-handler`. Springy but calm transitions (200–350ms).
- Cards rise and fade in on first load (staggered 60ms).
- Shared-element-like feel from EventCard → Event detail hero where feasible.
- Haptics (`expo-haptics`) on confirm, publish, successful scan, payment success.
- Payment success / show published: brief celebratory animation (sparks/confetti in turmeric and vermilion, < 1.2s).
- Respect "reduce motion": no large animations when enabled.
- White bottom tab bar; the active tab has a filled vermilion icon, bold label and a short vermilion bar on top.

### 7.6 Imagery
Use only our own photos (in `/app/assets/photos`: Kalaripayattu fire rings, sparks, urumi, swords and shields, the paper ticket) and original illustrations. Placeholder images for seed data should be our photos or plain illustrated art-form icons — no stock photos of identifiable people.

## 8. Architecture

```
/                     monorepo
├── CLAUDE.md
├── app/              Expo (React Native, TypeScript, expo-router) — SDK 58
│   ├── src/app/      routes: (customer)/..., (artist)/..., onboarding/...  (Expo SDK 58 default location)
│   ├── src/components/ui, src/features/*, src/lib (api, i18n, theme, storage, offline queue)
│   ├── src/i18n/{en,hi,bn,mr,ta,te,kn,ml,gu,pa,or}.json
│   └── assets/{photos,fonts,motifs}
├── backend/          Python 3.11+, FastAPI
│   ├── app/api/      routers: auth, shows, venues, bookings, tickets, guides, requests, contracts, payments, reviews, agent, voice, notifications, helper
│   ├── app/agent/    llm.py (provider switch), tools.py, loop.py, memory.py, prompts/
│   ├── app/voice/    sarvam_stt.py, sarvam_tts.py, translate.py, audio.py (ffmpeg)
│   ├── app/jobs/     scheduler.py (APScheduler): unsold seats, payment follow-ups, reminders, weekly summary
│   ├── app/services/ pricing.py, contracts_pdf.py, payments_razorpay.py, push.py, qr.py
│   └── tests/
├── supabase/         migrations/*.sql, seed.sql
└── docs/             architecture.md, demo-script.md, api.md
```

- **App**: Expo (latest stable SDK), TypeScript strict, expo-router, TanStack Query for server state, Zustand for local state, react-native-maps, expo-location, expo-audio (record + playback), expo-camera (QR scan), expo-notifications, expo-haptics, expo-image, react-native-svg, react-native-reanimated, i18next + react-i18next, MMKV or AsyncStorage for cache + offline queue, react-native-qrcode-svg.
- **Backend**: FastAPI, Pydantic, supabase-py (or SQLAlchemy to Postgres), APScheduler, httpx, ffmpeg, ReportLab or WeasyPrint for contract PDFs, Razorpay Python SDK (test mode).
- **Data + storage + auth**: Supabase (Postgres + PostGIS, Storage for media). Phone OTP is handled by the FastAPI backend (Supabase Auth phone login needs a paid SMS provider): it issues its own JWT; `DEMO_OTP=true` accepts OTP `123456` and the app shows a `TEST MODE` label. RLS is on for every table with no public policies; the app reaches data only through the backend. Migrations: `supabase db push --db-url $DATABASE_URL`; seed/reset: `uv run python -m app.db seed` or `POST /dev/reset`.
- **Push**: Expo push notifications (send from backend via Expo push API).
- **Hosting**: backend on Render or Railway; during development use ngrok or the local network. App runs in Expo Go during development; demo build is an APK via EAS Build. If a native module is not supported in Expo Go, switch to a development build and tell the human.
- **Secrets**: the GitHub repo is **public**. Secrets live only in `.env` files, which are in `.gitignore` from the first commit; provide `.env.example` files with placeholder values. Never hard-code a key in source, tests, docs or seed data. Before each commit, check that no secret is staged.

## 9. Data model (Supabase / Postgres)

Use UUID primary keys, `created_at`/`updated_at`, and row-level security where it is simple. Core tables:

- `profiles` (id = auth user, phone, name, role: customer|artist|guide|helper, language, home_location geography, avatar_url)
- `artists` (profile_id, troupe_name, art_forms[], bio, bio_translations jsonb, troupe_size, travel_radius_km, usual_fee, languages[], video_url, verified bool, verification_notes, consent_audio_url, consent_at, managed_by_helper_id)
- `troupe_members` (artist_id, name, phone, share_percent)
- `art_forms` (slug, name translations, icon, story_sections jsonb per language)
- `venues` (name, address, location geography, capacity, type, added_by)
- `shows` (artist_id, venue_id, art_form, title, description, description_translations jsonb, starts_at, duration_min, seats_total, price, status: draft|published|cancelled|completed, media[], story_sections jsonb, deal_price, deal_active)
- `bookings` (show_id, customer_id, qty, amount, guide_booking_id, referral_code, status, payment_id)
- `tickets` (booking_id, serial_no, qr_token, checked_in_at)
- `guides` (profile_id, languages[], areas, rate_hour, rate_day, meeting_points jsonb)
- `guide_slots` / `guide_bookings`
- `requests` (organiser_id, details jsonb, budget, date, location, status) and `quotes` (request_id, artist_id, amount, terms, status)
- `contracts` (quote_id, artist_id, organiser_id, terms jsonb, pdf_url, artist_confirmed_at, organiser_confirmed_at, otp_verified)
- `payments` (type: ticket|advance|balance|tip|payout, amount, status, provider_ref, test_mode bool)
- `payouts` (artist_id, amount, split jsonb, status)
- `reviews`, `tips`
- `referral_partners` (name, type: driver|hotel|homestay, code, fee_percent)
- `agent_sessions`, `agent_messages` (role, text, original_language_text, audio_url, tool_calls jsonb)
- `agent_memory` (artist_id, key, value, updated_at)
- `pending_actions` (artist_id, tool, args jsonb, summary, summary_translations, status: waiting|approved|rejected|expired, decided_at, decided_by)
- `notifications` (profile_id, title, body, audio_url, data jsonb, read_at)
- `audit_log` (actor_id, on_behalf_of, action, data jsonb) — every helper action and every approval

## 10. Seed data (for the demo)

Seed ~12 shows and ~5 guides across Munnar, Kochi, Udupi and Mysuru so the map looks alive tonight and this weekend. Use **fictional troupe and venue names** (do not use real businesses' names). Include:
- A Kalaripayattu show in Anachal, Munnar, 6–7 pm tonight, 50 seats, ₹400, 30 sold (60%) — this is our field-story show and the main demo listing.
- Kathakali and Mohiniyattam in Kochi; Yakshagana in Udupi; Dollu Kunitha and a Channapatna toy-making demo near Mysuru.
- Guides speaking English, Hindi, Malayalam, Kannada, Tamil.
- One private booking request from a school (Republic Day, 26 Jan, ₹25,000) waiting in an artist's inbox.
- One unpaid balance (day 8 after an event) to show payment follow-up.
- Story-mode content for Kalaripayattu in English, Hindi, Malayalam (written by us — keep it accurate and respectful; flag anything uncertain for the team to check).

Provide a **Demo reset** button (hidden in settings, behind a long-press) that restores the seed state before each run.

## 11. Build phases (in order; one phase per session; follow the protocol in docs/build-guide.md)

Each phase ends with: it runs on a real Android phone via Expo Go (or dev build), no TypeScript errors, the phase's acceptance checks pass, the human has tested it using your 🙋 YOUR TURN test steps, a short summary of what changed, a git commit + push, and the phase ticked in §14.

**Setup — one-time**: git init, `.gitignore` that blocks every `.env`/key file, first commit, public GitHub repo `sutradhar` created with `gh` and pushed, Sarvam docs MCP added (`claude mcp add --transport http sarvam-docs https://docs.sarvam.ai/_mcp/server`; tell the human to restart Claude Code afterwards), `docs/` folder in place. Human-only steps (gh login, GitHub secret scanning, photos) via 🙋 YOUR TURN. ✅ Public repo on GitHub with CLAUDE.md, docs/build-guide.md and photos; no secrets.

**Phase 0 — Scaffold**: monorepo layout, Expo app with expo-router + TS strict, FastAPI skeleton with health check, Supabase project wiring, `.env.example` files, lint/format, README with run commands. ✅ App shows a themed splash and home placeholder; backend `/health` returns ok from the phone.

**Phase 1 — Design system**: theme tokens, fonts (including Indic), all UI components from §7.4, original folk motifs as SVG, motion primitives, a hidden **Design Gallery** screen showing every component. ✅ Gallery looks polished and folk-styled on a low-end phone; Malayalam and Kannada text render correctly.

**Phase 2 — Data + API**: Supabase migrations for §9, seed data §10, FastAPI CRUD for shows, venues, bookings, tickets, guides; phone-OTP auth with demo OTP. ✅ App signs in with demo OTP and lists seeded shows from the API.

**Phase 3 — Customer core**: onboarding, Home (tonight/weekend/deals/guides), list ⇄ map with custom markers and bottom sheet, filters, search, event detail, booking with optional guide, Razorpay test payment (+ mock fallback), ticket wallet with QR and paper-ticket design. ✅ A tourist can find the Munnar show on the map, book 2 seats, pay in test mode and see a QR ticket.

**Phase 4 — Artist core (tap-based)**: artist onboarding (form), dashboard with seats ring and earnings, host-a-show flow with venue picker and fair-price suggestion, preview-as-customer, publish with confirmation + undo, show detail with live stats, QR ticket scanner (works offline), earnings and troupe split. ✅ An artist creates and publishes a show; it appears on the customer map; scanning the customer's QR checks them in.

**Phase 5 — Voice agent**: MicButton UX, recording/upload, ffmpeg + Sarvam STT, LLM provider switch, tool calling with the tools in §6.3, pending-action approval cards, TTS replies, transcript + visual cards, read-aloud on every artist screen, voice-filled forms, voice-led onboarding, per-artist memory. ✅ In Malayalam: "Saturday 6 pm, [venue], 50 seats, 400 rupees" creates a draft show, the agent reads back a summary, "haan" publishes it.

**Phase 6 — Proactive agent + notifications**: scheduler jobs from §6.5, Expo push with voice playback, last-minute deal flow end to end, weekly summary. ✅ Unsold-seats job proposes a discount; artist approves by voice; deal appears for customers with a push notification.

**Phase 7 — Private bookings, contracts, payment follow-up**: organiser request flow, artist inbox with accept/decline/counter by voice or tap, quote → contract PDF → read aloud → artist Yes + OTP → organiser confirms → advance (test mode) → follow-up reminders day 3/7/14. ✅ The seeded school request goes from request to signed contract to paid advance; the seeded unpaid balance shows the reminder trail.

**Phase 8 — Experience extras**: story mode player (background audio, sections, transcript, languages), tips and reviews, guides booking, referral partner codes and QR, open split on checkout, report scam/fake shows (team addition). Helper (Kala Mitra) mode was dropped by the team on 13 Dec 2026. ✅ A tourist plays the Kalaripayattu story in Hindi during the show and tips the troupe afterwards.

**Phase 9 — Hardening + demo**: offline queue and retries everywhere, performance pass on a low-end phone, i18n completeness (no missing keys in ml/kn/hi), accessibility labels, error states, empty states, Demo reset, `docs/demo-script.md`, EAS build of an installable APK. ✅ The full demo script runs start to finish twice in a row without a crash, including once with mobile data turned off and on mid-flow.

## 12. Finale demo script (what everything builds towards, ~4 minutes)
1. Tourist (English): opens app in Munnar → map → tonight's Kalaripayattu, 18 seats left → books 2 → test payment → paper-style QR ticket.
2. Story mode plays in English: what Kalaripayattu is and what to watch for.
3. Artist (Malayalam, by voice): "How many seats are sold?" → agent answers aloud. Agent proactively: "18 seats unsold, offer them at ₹300?" → "haan" → deal goes live, push arrives on the tourist phone.
4. Artist scans the tourist's ticket at the door.
5. Artist creates next Saturday's show entirely by voice.
6. Private booking: school request → artist accepts by voice → contract read aloud → Yes + OTP → advance paid (test mode).
7. Payment follow-up trail on an older booking.
8. After the show: tourist tips the troupe; artist hears "₹200 tip received".

## 13. Working agreements for Claude Code
- Plan, then build: at the start of each phase write a short plan and start building without waiting, unless the plan deletes existing work, changes the stack or costs money (then ask). The human is a solo builder who orchestrates; never ask them to write code.
- Keep commits small and meaningful; never commit secrets; update `.env.example` when adding a variable.
- If an API detail is uncertain (Sarvam, Razorpay, Expo SDK changes), check current docs before coding. Do not invent endpoints.
- If a package does not work in Expo Go, say so and propose the dev-build path.
- Write a few focused tests for the agent tools, approval gates, pricing and ticket validation. UI tests are optional.
- Label every simulation visibly (`TEST MODE`) and list all simulations in `README.md`.
- Keep copy warm, short and respectful of the art forms. Never invent facts about an art form; mark uncertain content with `TODO(team-check)`.
- Whenever you need the human (accounts, keys, logins, installs needing sudo, phone testing, decisions), use the 🙋 YOUR TURN box from docs/build-guide.md §3 with exact numbered steps, then wait for `done`.
- After each phase, update the "Status" section below with the date and any leftovers, and end with "Say `next phase` to start Phase N: <name>."

## 14. Status
- [x] Setup — repo, .gitignore, public GitHub, Sarvam docs MCP (8 Dec 2026). Repo: github.com/vachanm/sutradhar; secret scanning + push protection on. Leftover: Node is v25 (not LTS) — switch to 24 LTS if Expo complains in Phase 0.
- [x] Phase 0 — Scaffold (11 Dec 2026). Expo SDK 58 (routes in `app/src/app/`), FastAPI on Python 3.13 via uv, Supabase project linked (legacy JWT keys), `/health` verifies Supabase URL + service key. Node 25 works so far. Leftovers: Expo Go shows its own splash, so an in-app overlay mimics ours (real splash appears in the APK); harmless Starlette `httpx2` deprecation warning in tests.
- [x] Phase 1 — Design system (11 Dec 2026). Tokens, script-aware `Text` with lazy Indic fonts, 11 UI languages (Sarvam's full voice set), original SVG motifs, all §7.4 components + motion, hidden Design Gallery (long-press the Home title → `/dev/gallery`). Native strings reviewed by the team (11 Dec). Leftovers: MicButton/ReadAloud/StoryPlayer are UI-only until Phases 5/8; icon font (~1.3 MB) could be subset in Phase 9; `muted` caption colour is 3.9:1 on paper (captions only, never body text).
- [x] Phase 2 — Data + API (11 Dec 2026). 30-table schema with PostGIS + deny-all RLS, relative-date seed (`POST /dev/reset`), backend-issued OTP auth (demo `123456`), 25 endpoints (shows/venues/bookings with seat locking/mock pay/tickets/check-in/guides/art forms), sign-in + show list in the app, 21 backend tests. Story text reviewed by the team. Leftovers: Supabase project is in Singapore (ap-southeast-1), fine for the demo.
- [x] Phase 3 — Customer core (11 Dec 2026). Onboarding (language → location/demo place → interests), tabs with lamp-dot bar, Explore (tonight/weekend/deals/guides, list ⇄ clustered map, filters), search, event detail (live seats, mini-map, story sections, open split), booking with guide add-on + referral, Razorpay TEST payment links (signature-verified callback, server check fallback, test refunds) + in-app test payment, wallet with paper QR ticket, countdown, calendar, directions, cancel/refund; profile (saved shows, payment history, language), dev "Start over". 11 languages, 29 backend tests. Leftovers: voice search wired in Phase 5 (mic shows a notice); show+guide+homestay-dinner bundle not built (guide add-on only); Google Maps API key needed for the Phase 9 APK; AI-translated descriptions come with the agent in Phase 5.
- [x] Phase 4 — Artist core (11 Dec 2026). Two modes (onboarding "who are you", sign-in picks artist side, switch in settings), artist onboarding form, dashboard (next show seats ring, ticket money, week), host-a-show wizard (venue picker + drop-a-pin, fair-price suggestion, photo compress + upload to Supabase Storage, preview-as-customer, publish with confirm card + 10 s undo), manage show (live stats, bookings, cancel + refunds), offline-capable door scanner (downloaded list, queued scans, batch sync), earnings by week/month/all, troupe split editor, TEST MODE payouts. 131 new strings × 11 languages, 34 backend tests, `python -m app.db latest-qr` dev helper. Leftovers: read-aloud + mic on artist screens and voice-led onboarding come in Phase 5; guide sub-role screens in Phase 8; requests inbox in Phase 7.
- [x] Phase 5 — Voice agent (13 Dec 2026). Talk to Sutradhar screen (tap mic → ffmpeg → Sarvam saaras:v4 transcribe+translate → agent → bulbul:v4-flash reply, transcript + cards, type-instead, offline retry); LLM provider switch (`sarvam-105b-conversations` default with fallback; Claude provider wired), 22 tools from §6.3 with pending-action approval gates (yes/no word list in 11 languages + LLM judge for free-form yes like "haa madbidi"; utterance, timestamp and decider audit-logged); reply in the language actually spoken (script-aware, code-mixed OK); after a voice draft the show page opens with a docked agent (say yes or tap Yes); read-aloud + mic on every artist screen; voice-filled Host a show and voice-led artist sign-up; per-artist memory (usual venue/time/seats/price); availability table. Uploads fixed for Expo SDK 58 fetch (bytes via expo-file-system). 105 backend tests. Leftovers: first voice turn ~5 s (target < 4 s, Phase 9 perf pass); Claude provider untested (no key); voice consent recording comes with Helper mode (Phase 8); request/contract tools (accept/decline/counter/contract) arrive in Phase 7; new dock strings (agent.sayYes, agent.tapToSpeak) need a native-speaker check.
- [x] Design revamp (13 Dec 2026, between Phases 5 and 6). Team's drum logo as app icon/splash/in-app `Logo`; booking-app layout (District/BookMyShow style): photo sign-in, light onboarding, Explore with location + search header, art-form categories, Tonight carousel and poster rows, BookMyShow-style show page and booking, ticket stubs, DM Sans only (Fraunces dropped), white surfaces. Tab layouts now wait for the saved sign-in (deep links). Web preview helpers: maps stub in `metro.config.js`, web output `single`. Leftover: new strings need a native-speaker check; Expo patch updates available (`npx expo install --fix` when convenient).
- [x] Phase 6 — Proactive agent + notifications (13 Dec 2026). APScheduler jobs (`app/jobs/`): unsold seats → one deal question per artist (yes by voice/tap → deal live + nearby customers told), reminders (artist 24 h/2 h, customer 1 h), payment follow-ups day 3/7/14 with artist escalation, Monday summary; booking and cancellation alerts (refund + similar show). Notifications stored in the reader's language with play-aloud; inbox + bell; devices table (push token + browsing place); Expo push sender; dev buttons to run jobs. Also: Host a show fully customisable — 149-form art catalogue with search/categories/add-your-own (also in artist sign-up and the agent), any date/time via native pickers, any duration, typeable seats. 113 backend tests. Leftovers: Expo Go on Android can't receive remote push, so the app polls every 20 s and shows local notifications (only while the app runs) — real push needs a development build with Firebase (plan: Phase 9 with the APK); new strings need a native-speaker check; private-booking substitutes on cancel come in Phase 7.
- [x] Phase 7 — Private bookings, contracts, follow-up (13 Dec 2026). Organiser request flow (form or voice) matched to troupes by art form + travel radius; artist inbox (New/Booked/Past) with accept at budget (= deal → contract), counter-offer (organiser decides) or decline, by tap or voice; contract terms + plain summary read aloud in the artist's language + one-page PDF (private expiring link); artist signs with Yes + OTP, organiser signs, advance/balance in TEST MODE (Razorpay link or in-app); payment trail with day 3/7/14 reminders and manual remind; recovery on artist cancel (refund + up to 3 substitute troupes the organiser can invite). Agent tools: accept_request, send_counter_offer, decline_request, create_contract, confirm_contract (OTP), cancel_contract, send_payment_reminder. Fixes: approvals can't be decided in the turn that created them; app waits for saved sign-in before any screen (notification deep links); OTP wrong-attempt counter now counts; Host a show warns if the start is < 30 min away and no longer duplicates drafts on retry; server rule errors shown in plain words. 119 backend tests. Leftovers: ~160 new strings were drafted with Sarvam translate (code-mixed style) and need a native-speaker check; the contract PDF is English (the artist hears it in their language); first troupe to accept at budget wins the request.
- [x] Phase 8 — Experience extras (13 Dec 2026). Story mode per show in any of 11 languages (team text for en/hi/ml, others Sarvam-translated once, stored, labelled) with Sarvam TTS, sections, transcript, speed, background/lock-screen play (installed app); after the show: stars + review, tips (UPI TEST MODE, artist hears '₹200 tip received'), follow; guides: browse by language/area, profile, book a slot + pay, in Tickets; Guide home for guides (bookings, slots, rates, languages, areas, meeting points); referral partners (QR scan on booking, fee recorded/cancelled, partner QR + earnings in Developer tools); open split on checkout; report scam/fake shows (team addition: 3 reports hide a show, review queue). Kala Mitra helper mode dropped by the team. Sarvam 402 (no credits) now reported clearly. 125 backend tests. Leftovers: phone test of Phase 8 not done yet (team chose to move on); Sarvam account ran out of credits on 13 Dec — voice paused until topped up; new strings need a native-speaker check (hi/bn drafted by Sarvam, others by Claude).
- [x] Phase 9 — Hardening + demo (13 Dec 2026). Backend deployed on Render free (Docker, Singapore): https://sutradhar-api-pmdj.onrender.com — secrets only in the Render dashboard, UptimeRobot pings `/health` every 5 min to limit sleeping. Offline hardening: GET retries with backoff + "waking the server" detection, NetInfo-driven offline pill, 24 h persisted query cache, outbox for saves/follows/reviews/read marks (never money or approvals). Android APK via EAS (`preview` profile, project @vachanm/sutradhar): Google Maps key as a sensitive EAS env var, launch crash fixed (R8 stripped WorkManager's Room database → expo-build-properties keep rules), phone CPUs only (74 MB, was 141 MB). Screen-reader labels pass (stars, story speed added; 662 keys × 11 languages), `docs/demo-script.md`; demo script run twice on a Motorola Edge incl. data off/on mid-flow. Leftovers: Firebase/remote push skipped by the team (app polls every 20 s and shows local notifications while open); Sarvam credits need a top-up for voice (no rebuild needed); native-speaker check of the newer strings; free Render cold start ~50 s if the monitor misses; optional: restrict the Maps key to package `app.sutradhar` + the EAS SHA-1; first voice turn ~5 s (target < 4 s).

Team: Unemployed Avengers. One developer orchestrates Claude Code; Claude Code writes all the code.
