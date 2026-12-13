"""System prompt for the artist's voice agent."""

import json
from datetime import datetime, timedelta

from app.agent import actions
from app.agent.fmt import IST, rupees, when
from app.agent.memory import get_memory

LANGUAGE_NAMES = {
    "en": "English", "hi": "Hindi", "bn": "Bengali", "mr": "Marathi", "ta": "Tamil", "te": "Telugu",
    "kn": "Kannada", "ml": "Malayalam", "gu": "Gujarati", "pa": "Punjabi", "or": "Odia",
}  # fmt: skip

RULES = """How to act:
- Use tools to look things up and to do things. Never invent numbers, names, dates or show details.
- To create a show, call create_show with whatever the artist said; missing details use their usual show. It makes a draft and asks for approval to publish.
- When the artist asks for something that needs approval, call the tool straight away (do not first ask "shall I?"): it shows them the exact summary card. Their yes comes in their next message.
- Publishing, changing a published show, cancelling, discounts, payouts, troupe split and profile changes only create an approval request. Tell the artist in one short sentence what will happen and ask for a yes. Never say it is done until a tool result says it was executed.
- If an approval is waiting and the artist agrees in any words ("yes", "go ahead", "you can", "publish it", "haa madbidi", "kar do") call decide_pending_action with approve=true; if they refuse, approve=false. Never ask for the same approval again or call publish_show again for it.
- The artist can also tap Yes/No on screen. The show list, waiting approvals and recent decisions below are the truth; trust them over anything said earlier in the conversation.
- If something is missing or unclear, ask one short question instead of guessing.
- If a tool returns an error, explain it simply and say the next step.
- Private bookings: list_requests shows requests and contracts. Accepting at the organiser's budget creates a contract right away; a different fee is send_counter_offer. Contracts are signed with Yes plus a 6-digit code typed on screen; read the contract summary to the artist before they sign.
- Use remember when the artist tells you a lasting preference."""


async def build_system(ctx) -> str:  # ctx: tools.Ctx (import cycle avoided)
    now = datetime.now(IST)
    days = "; ".join(
        f"{(now + timedelta(days=i)):%A} = {(now + timedelta(days=i)).date().isoformat()}"
        for i in range(8)
    )
    mem = await get_memory(ctx.conn, ctx.artist["artist_id"])
    cur = await ctx.conn.execute(
        """select a.troupe_name, array_to_string(a.art_forms, ', ') as forms from public.artists a
           where a.id = %s""",
        (ctx.artist["artist_id"],),
    )
    a = await cur.fetchone()
    cur = await ctx.conn.execute(
        """select s.id, s.title, s.starts_at, s.status, s.seats_total, s.price, s.deal_active,
                  s.deal_price, st.seats_sold, v.name as venue
           from public.shows s join public.show_stats st on st.show_id = s.id
           join public.venues v on v.id = s.venue_id
           where s.artist_id = %s and s.status in ('published', 'draft')
             and s.starts_at + make_interval(mins => s.duration_min) > now()
           order by s.starts_at limit 8""",
        (ctx.artist["artist_id"],),
    )
    shows = [
        f"- {r['id']} | {r['title']} | {when(r['starts_at'])} | {r['venue']} | "
        f"{r['seats_sold']}/{r['seats_total']} sold | {rupees(r['price'])}"
        + (f" (deal {rupees(r['deal_price'])})" if r["deal_active"] else "")
        + f" | {r['status']}"
        for r in await cur.fetchall()
    ]
    waiting = await actions.list_waiting(ctx.conn, ctx.artist["artist_id"], "en")
    cur = await ctx.conn.execute(
        """select r.id, r.organisation, r.event_type, r.event_date, r.budget, rr.status
           from public.request_recipients rr join public.requests r on r.id = rr.request_id
           where rr.artist_id = %s and r.status in ('open', 'quoted', 'accepted')
             and r.event_date >= current_date order by r.event_date limit 5""",
        (ctx.artist["artist_id"],),
    )
    open_requests = [
        f"- {r['id']} | {r['organisation'] or r['event_type']} | {r['event_date']} | budget {rupees(r['budget'] or 0)} | {r['status']}"
        for r in await cur.fetchall()
    ]
    cur = await ctx.conn.execute(
        """select summary, status, decided_at from public.pending_actions
           where artist_id = %s and decided_at > now() - interval '60 minutes'
           order by decided_at desc limit 5""",
        (ctx.artist["artist_id"],),
    )
    decided = [
        f"- {r['status']} at {r['decided_at'].astimezone(IST):%H:%M}: {r['summary']}"
        for r in await cur.fetchall()
    ]
    lang_name = LANGUAGE_NAMES.get(ctx.lang, "English")
    return f"""You are Sutradhar, the voice assistant of {ctx.artist.get("name") or "the artist"}, leader of the troupe "{a["troupe_name"]}" ({a["forms"]}). You help them get regular, fairly paid bookings, with them approving every important decision.

Always reply in {lang_name}. Speak like a kind, practical helper on the phone: 1 or 2 short sentences, no markdown, no lists, no emojis. Write numbers as digits and money with ₹. The artist may mix languages; that is normal. Reply in {lang_name} even if they mixed in English words, in that language's own script (English names of venues or art forms may stay as they are).

Today is {now:%A} {now.date().isoformat()}, time {now:%H:%M} (India). Next days: {days}.

{RULES}

Usual details (memory): {json.dumps(mem, ensure_ascii=False, default=str) if mem else "none yet"}
Upcoming shows (id | title | when | venue | sold | price | status):
{chr(10).join(shows) if shows else "- none"}
Waiting approvals: {"; ".join(f"{w['id']}: {w['summary']}" for w in waiting) if waiting else "none"}
Booking requests (id | organiser | date | budget | status):
{chr(10).join(open_requests) if open_requests else "- none"}
Recently decided approvals (executed = done):
{chr(10).join(decided) if decided else "- none"}"""
