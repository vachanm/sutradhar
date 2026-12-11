# Sutradhar API

FastAPI backend in `backend/`. Live, interactive docs: run the backend and open `/docs`.

All errors look like `{"error": {"code": "...", "message": "..."}}`. The app turns `code` into a translated sentence. Send `Authorization: Bearer <token>` for endpoints marked 🔒 (customer) or 🎭 (artist).

| Method | Path | Who | What |
|---|---|---|---|
| GET | `/health` | public | API + Supabase status |
| POST | `/auth/otp/request` | public | Send code (TEST MODE: no SMS, code `123456`) |
| POST | `/auth/otp/verify` | public | Verify code → `{token, profile, is_new}` |
| GET / PATCH | `/me` | 🔒 | Profile; update name, language, home location |
| GET | `/art-forms?lang=` | public | Art forms with localised names |
| GET | `/art-forms/{slug}/story?lang=` | public | Story-mode sections (falls back to English) |
| GET | `/shows?when=tonight\|tomorrow\|weekend\|upcoming&on=&lat=&lng=&radius_km=&art_form=&max_price=&deals=&family=&story_language=&q=&sort=&lang=` | public | Published shows with seats left, distance, artist, venue |
| GET | `/shows/{id}` | public | One show |
| GET | `/me/shows?status=` | 🎭 | Artist's own shows, incl. drafts, with sold/revenue/checked-in |
| POST | `/shows` | 🎭 | Create a draft |
| PATCH | `/shows/{id}` | 🎭 | Edit (can't drop seats below those sold) |
| POST | `/shows/{id}/publish` · `/unpublish` · `/cancel` | 🎭 | Publish; undo publish (no bookings yet); cancel + refund all (TEST MODE) |
| GET | `/shows/{id}/tickets` | 🎭 | Ticket list for offline door scanning |
| GET / POST | `/venues?lat=&lng=&q=` | public / 🔒 | Venues by distance; add a venue (drop a pin) |
| POST | `/bookings` | 🔒 | Hold seats for 10 minutes (`{show_id, qty, referral_code?}`) |
| POST | `/bookings/{id}/pay/mock` | 🔒 | TEST MODE payment → confirmed + ticket |
| POST | `/bookings/{id}/cancel` | 🔒 | Cancel a hold, or refund ≥ 24 h before the show |
| GET | `/bookings`, `/bookings/{id}` | 🔒 | My bookings |
| GET | `/tickets` | 🔒 | Wallet: confirmed tickets with QR token |
| POST | `/tickets/check-in` | 🎭 | Door scan → `valid` / `used` / `invalid` / `wrong_show` |
| GET | `/guides?lat=&lng=&language=&area=`, `/guides/{id}` | public | Guides by distance/language; open slots |
| POST | `/dev/reset` | demo | Restore seed data (`DEMO_MODE=true`) |
| GET | `/dev/demo-accounts` | demo | Demo phone numbers for the sign-in helper |

Seat safety: a booking locks the show row, counts confirmed seats plus unexpired holds, and refuses if there aren't enough (`not_enough_seats`, `sold_out`). Paying after a hold expired only succeeds if the seats are still free.
