# Sutradhar — finale demo script (~4 minutes)

Two phones: **Tourist phone** (Demo Tourist) and **Artist phone** (Rajan Gurukkal, Mazhavil Kalari Sangham, app in Malayalam). All money and OTPs are **TEST MODE** — say so once at the start.

## Before you go on stage (10 minutes before)

1. Open `https://sutradhar-api-pmdj.onrender.com/health` in a browser — wait for `"status":"ok"` (wakes the free server).
2. On either phone: Profile/More → long-press for **Developer tools** → **Reset demo data**. Tonight's Kalaripayattu goes back to 30 of 50 sold.
3. Tourist phone: signed in as **Demo Tourist**, place **Munnar**, app in English, notifications allowed. Leave the app open on Explore.
4. Artist phone: signed in as **Rajan** (90000 00001, code `123456`), app language **മലയാളം**, volume up.
5. Check the Sarvam dashboard has credits (voice needs them).
6. Optional: a printed partner QR (Developer tools → Referral partners → Suresh) for the referral moment.

## The story (say it in one line)
"On 27 September we watched a Kalaripayattu show in Munnar that we only found because our taxi driver told us. Paper ticket, cash, no story in our language, no way to tip — and the hall was 60% full. Sutradhar fixes every one of those gaps."

## 1. Tourist finds and books (Tourist phone, English) — 45 s
- Explore → tap the **map** icon → Munnar → **Kalaripayattu: Fire and Steel**, tonight 6 pm, **20 seats left**.
- **Book seats** → 2 seats → (optional: **Scan QR** → driver Suresh's code: "the taxi driver now earns a fee") → note the **open split** ("₹X to the artists, ₹Y to the village fund") → **Pay** → Razorpay test card `4111 1111 1111 1111` or the in-app test payment.
- The **paper-style QR ticket** appears.

## 2. Story mode (Tourist phone) — 25 s
- On the ticket → **Listen to the story** → plays in English: what Kalaripayattu is, what to watch for. Tap **हिन्दी** to show it switches language.

## 3. The agent works for the artist (Artist phone, Malayalam) — 50 s
- Home → big mic → say **"എത്ര സീറ്റ് വിറ്റു?"** ("how many seats sold?") → it answers aloud: 32 of 50.
- Proactive deal: Developer tools → **Unsold seats → offer a deal** (in real life this runs by itself two hours before the show) → a notification arrives: "18 seats unsold, offer them at ₹300 instead of ₹400?"
- Open **Talk to Sutradhar** → say **"ഹാ"** → "deal is live, customers told".
- **Tourist phone**: within ~20 s "**Last-minute deal near you**" pops up.

## 4. Door check-in (Artist phone) — 15 s
- Home → **Scan tickets** → scan the tourist's QR → green **valid** + haptic. Works offline too.

## 5. A new show entirely by voice (Artist phone) — 30 s
- Mic → **"അടുത്ത ശനിയാഴ്ച വൈകുന്നേരം 6 മണിക്ക് Mazhavil Kalari Hall-ൽ show, 50 seats, 400 രൂപ"** → the draft opens with the Sutradhar panel → say **"ഹാ"** → published (sparks).

## 6. Private booking + contract (Artist phone) — 45 s
- Home → **Booking requests** → Hillview Public School, Republic Day, ₹25,000.
- Mic → **"സ്കൂളിന്റെ റിക്വസ്റ്റ് സ്വീകരിക്കൂ"** → approval card → **"ഹാ"** → contract drafted.
- On the request: tap the speaker — the contract is **read aloud in Malayalam** → **Yes, sign** → **Send code** → `123456` → signed.
- (If time: Organiser phone/Anita → My requests → **Sign contract** → **Pay advance ₹7,500**, TEST MODE.)

## 7. Payment follow-up trail (Artist phone) — 15 s
- Booking requests → **Booked** → **Tea Valley Resorts**: advance paid, ₹21,000 balance due, reminders sent on day 3 and day 7 — "day 14 escalates to the artist automatically".

## 8. Tip and close (both phones) — 20 s
- Tourist phone: ticket → **Tip the artists** → ₹200 → test payment.
- Artist phone: notification "**₹200 tip received**" → tap play to hear it in Malayalam.
- Close: "Tourists want these shows. Artists want these tourists. Sutradhar is the link — and it speaks the artist's language."

## If something goes wrong

| Problem | Do this |
|---|---|
| Server slow at the start | It was asleep (free plan). Wait for the "Waking up the server…" bar; keep talking. |
| Voice doesn't answer | Sarvam credits or network. Tap **Type instead** on the Talk screen and type the same sentence (text replies still work). |
| Deal push doesn't pop on the tourist phone | Open the bell on Explore — the deal is in Notifications; or show Explore → Last-minute deals. |
| Razorpay page slow | Close it and use the in-app **test payment** (same result, TEST MODE). |
| Mobile data drops | The app shows saved data and "will send when online"; the door scanner works offline. Turn data back on and continue. |
| Anything stuck | Developer tools → **Reset demo data**, start from step 1. |
