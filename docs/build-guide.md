# Sutradhar — Build Guide (for Claude Code)

> **For the human:** put this file at `docs/build-guide.md` and `CLAUDE.md` in the repo root, open the folder in VS Code, run `claude`, and type **`next phase`**. That's all. Claude Code will build, and whenever it needs you it will stop and show a **🙋 YOUR TURN** box with exact steps. Do them, then reply `done` (or paste the error). Other things you can type are listed in §2.

Everything below is written for Claude Code.

---

## 1. Session protocol (follow every time)

When the human types **`next phase`**:

1. Read `CLAUDE.md` (spec) and this file. Read the **Status** section at the end of `CLAUDE.md` and find the first unticked phase. That is the current phase.
2. Check today's date against the schedule in §5. If we are behind, say so in one line and propose what to cut (cut order in §5).
3. Check the **prerequisites** for the phase in §4. If anything only the human can do is missing, stop and show a 🙋 YOUR TURN box (format in §3). Do not continue until they reply `done`.
4. Write a **short plan** (5–10 bullets: what you'll build, files/areas you'll touch, risks). Then **start building straight away** — do not wait for approval, unless the plan involves deleting existing work, changing the stack, or spending money; in those cases ask first.
5. Build the phase. Work in small steps, run type checks/tests as you go, and fix your own errors before involving the human.
6. When the code is ready, show a 🙋 YOUR TURN box with the **exact test steps** on the phone (commands to run, what to tap, what they should see). Wait.
7. If the human reports a problem, fix it and repeat step 6. If they say it works:
   - make sure no secret is staged (`git status`, check for `.env`/keys), then commit with a clear message and push;
   - tick the phase in the Status section of `CLAUDE.md` with the date, and add a one-line note of anything left over;
   - end with: what was built (3–5 bullets), anything simulated, and **"Say `next phase` to start Phase N: <name>."**

Rules:
- One phase per session. If a session gets long, finish the current step, commit, and tell the human to start a fresh session with `/clear` and `next phase`.
- Never ask the human to write or edit code. If something needs code, you do it.
- Never ask the human to paste keys into the chat. Keys go into `.env` files, which they edit themselves in VS Code.
- Commands that need the human's browser, accounts, phone, `sudo`, or interactive logins → 🙋 YOUR TURN. Everything else you run yourself.
- Before any `git push`, confirm nothing secret is staged. The repo is public.

## 2. Other things the human may type

| Human types | You do |
|---|---|
| `next phase` | §1 protocol |
| `status` | Show the phase checklist with dates, where we are vs the §5 schedule, and the next action |
| `bug: <description>` (maybe with a screenshot) | Reproduce if possible, fix, then give a 🙋 YOUR TURN test box. Commit when confirmed. |
| `redo design` / `make it nicer` | Improve the visual polish of the current or named screens within the design system in CLAUDE.md §7 |
| `demo` | Walk the human through the finale demo script (CLAUDE.md §12) on their phones, step by step, with a checklist |
| `deploy` | Guide deploying the backend (Render or Railway) and building the APK with EAS, with 🙋 boxes for the parts they must do |
| `help` | Show this table |

## 3. The 🙋 YOUR TURN format (use exactly this shape)

```
🙋 YOUR TURN  (about N minutes)

1. <one concrete action — where to click / what to type, exact text in backticks>
2. <next action>
3. <what you should see if it worked>

When finished, reply `done`. If anything looks different, paste the error or send a screenshot.
```

Rules for these boxes:
- Numbered, one action per step, in order. Assume the human is a beginner.
- Give full commands in code formatting and say which terminal/folder to run them in.
- For website steps, name the exact buttons/menus (e.g. "Supabase → Project Settings → API").
- For keys: say which `.env` file to open, the exact variable name, and where to copy the value from. Never ask them to send the value to you.
- For phone tests: list what to tap and what they should see on screen.
- Keep each box under ~10 steps; split into two boxes if needed.

## 4. Phase prerequisites (things only the human can do)

Check these at the start of each phase. Ask only for what is missing, just in time — not all at once.

| Phase | Human-only prerequisites |
|---|---|
| **Setup** (before Phase 0) | Node LTS, Python 3.11+, Git installed; GitHub CLI installed and logged in (`gh auth login` opens a browser); photos placed in `app/assets/photos`; after you create the public repo: turn on **Settings → Code security → Secret scanning + Push protection** on GitHub |
| **0 Scaffold** | Expo Go installed on their Android phone; phone and laptop on the same Wi-Fi (or use a tunnel); a Supabase project created (free) and its **Project URL**, **anon key** and **service-role key** pasted into the `.env` files you created |
| **2 Data + API** | Supabase database connection string / password in `backend/.env` if you need direct Postgres access; allow you to run migrations |
| **3 Customer core** | Razorpay account in **Test mode** and its **Test Key ID / Secret** in `backend/.env`. If maps need a Google Maps key for the build you choose, explain exactly how to get one (or keep using what works in Expo Go) |
| **5 Voice agent** | **ffmpeg** installed (give the exact install command for their OS); **Sarvam API key** in `backend/.env`; the LLM key for the chosen provider (`LLM_PROVIDER=sarvam` uses the Sarvam key; `anthropic` needs a separate key from console.anthropic.com) ; a few voice notes in Malayalam/Kannada from real speakers for testing (ask them to record on their phone) |
| **6 Proactive agent** | Expo account login (`npx eas login`) and project linked (`eas init`) so push notifications have a project ID |
| **9 Hardening + demo** | EAS build (logged in), a Render or Railway account connected to GitHub for the backend, env vars entered in that dashboard |

If a step fails on their machine (e.g. Windows path issues, `mkdir -p` not available), adapt the instructions to their OS. Ask once which OS they use if you can't tell from the environment.

## 5. Schedule (finale is 27 Dec 2026, Bengaluru)

| Dates | Phase |
|---|---|
| 8 Dec | Setup + 0 Scaffold |
| 9 Dec | 1 Design system |
| 10 Dec | 2 Data + API |
| 11–12 Dec | 3 Customer core |
| 13–14 Dec | 4 Artist core |
| 15–17 Dec | 5 Voice agent (hardest; most important) |
| 18 Dec | 6 Proactive agent |
| 19–20 Dec | 7 Private bookings + contracts |
| 21–22 Dec | 8 Extras |
| 23–24 Dec | 9 Hardening + APK |
| 25–26 Dec | Bug fixes only, rehearse demo, record a backup demo video |

**If behind, cut in this order:** referral partners → helper (Kala Mitra) mode → guide booking → tips/reviews → weekly summary → troupe split. **Never cut** Phases 3, 4 or 5, approval gates, or the artist accessibility rules (CLAUDE.md §4).

## 6. What each phase's test box should cover (minimum)

- **Setup:** repo visible on GitHub as public; `.env` not in the repo.
- **0:** app opens on the phone in Expo Go with the themed splash; backend health check reachable from the phone.
- **1:** Design Gallery shows all components; Malayalam/Kannada/Hindi text renders (no boxes); mic button animation is smooth on their phone.
- **2:** sign in with demo OTP `123456`; seeded shows load.
- **3:** find the Munnar Kalaripayattu show on the map → book 2 → test payment → paper-style QR ticket.
- **4:** switch to artist mode → create and publish a show → see it on the customer map → scan the customer ticket.
- **5:** in Malayalam by voice, create a show; hear the summary; say "haan"; show is published. Read-aloud works on 3 artist screens.
- **6:** trigger the unsold-seats job (give them a debug button/command) → artist approves discount by voice → push arrives on the customer phone.
- **7:** school request → accept → contract read aloud → Yes + OTP → advance paid (test mode); reminder trail visible.
- **8:** story mode plays in Hindi with screen locked; tip the troupe; artist hears the tip notification.
- **9:** full demo script twice in a row; once toggling mobile data off/on mid-flow; APK installs on a second phone.

Provide debug shortcuts (hidden, long-press on the logo) for triggering scheduled jobs, switching mode, and resetting the demo, so testing doesn't need waiting for real time to pass.

## 7. Finale checklist (show this when the human types `demo` close to 27 Dec)

- APK on two phones (tourist + artist), both charged, plus a power bank
- Backend deployed and warmed up 10 minutes before (free tiers sleep)
- Demo reset done right before going on stage
- Phone hotspot as backup internet
- Backup demo video on a laptop and a pen drive
- `TEST MODE` labels visible on payment and OTP screens; README lists all simulations
- Decide who speaks, who drives the tourist phone, who drives the artist phone (in Malayalam)
