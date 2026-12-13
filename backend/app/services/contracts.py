"""Simple booking agreements (CLAUDE.md §5.2 Contracts): who, what, when, where, fee,
advance %, balance due date, cancellation terms. Plain words, read aloud to the artist."""

import io
from datetime import date, datetime, time
from typing import Any

from reportlab.lib import colors
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
from reportlab.lib.units import mm
from reportlab.platypus import Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle

from app.agent.fmt import rupees

CANCELLATION = (
    "If the organiser cancels 7 or more days before the event, the advance is refunded in full; "
    "within 7 days, 50% of the advance is refunded. If the artists cancel, the full advance is "
    "refunded and Sutradhar offers the organiser a substitute troupe."
)


def split(fee: int, advance_percent: int) -> tuple[int, int]:
    advance = round(fee * advance_percent / 100)
    return advance, fee - advance


def build_terms(
    *,
    request: dict[str, Any],
    artist: dict[str, Any],
    art_form_name: str,
    fee: int,
    advance_percent: int,
) -> dict[str, Any]:
    advance, balance = split(fee, advance_percent)
    details = request.get("details") or {}
    start: time | None = request.get("start_time")
    return {
        "organiser": request.get("organisation") or details.get("contact_name") or "The organiser",
        "contact_name": details.get("contact_name"),
        "troupe": artist["troupe_name"],
        "artist_name": artist.get("name"),
        "art_form": art_form_name,
        "event_type": request["event_type"],
        "event_date": request["event_date"].isoformat(),
        "start_time": start.strftime("%H:%M") if start else None,
        "duration_min": details.get("duration_min") or 60,
        "audience_size": request.get("audience_size"),
        "venue": request.get("location_text") or "To be confirmed",
        "performers": artist.get("troupe_size"),
        "fee": fee,
        "advance_percent": advance_percent,
        "advance": advance,
        "balance": balance,
        "balance_terms": "Balance due on the day of the event.",
        "cancellation": CANCELLATION,
        "notes": details.get("notes"),
    }


def _when(t: dict[str, Any]) -> str:
    d = date.fromisoformat(t["event_date"])
    s = f"{d:%A} {d.day} {d:%B %Y}"
    if t.get("start_time"):
        hh, mm_ = (int(x) for x in t["start_time"].split(":"))
        h12 = hh % 12 or 12
        s += f", {h12}:{mm_:02d} {'am' if hh < 12 else 'pm'}"
    return s


def plain_summary(t: dict[str, Any]) -> str:
    """The contract in a few spoken sentences (translated + read aloud for the artist)."""
    return (
        f"{t['organiser']} books {t['troupe']} for a {t['art_form']} performance on {_when(t)}, "
        f"at {t['venue']}, for {t['duration_min']} minutes. "
        f"The fee is {rupees(t['fee'])}. An advance of {rupees(t['advance'])} "
        f"({t['advance_percent']}%) is paid after both sign, and {rupees(t['balance'])} "
        f"on the day of the event. If the organiser cancels 7 or more days before, the advance "
        f"is refunded in full; within 7 days, half. Do you agree?"
    )


def render_pdf(c: dict[str, Any]) -> bytes:
    """A one-page agreement. English (the legal copy); the artist hears it in their language."""
    t = c["terms"]
    buf = io.BytesIO()
    doc = SimpleDocTemplate(
        buf,
        pagesize=A4,
        leftMargin=18 * mm,
        rightMargin=18 * mm,
        topMargin=16 * mm,
        bottomMargin=16 * mm,
        title="Sutradhar booking agreement",
    )
    ss = getSampleStyleSheet()
    ink = colors.HexColor("#1F1612")
    verm = colors.HexColor("#C0391A")
    h = ParagraphStyle("h", parent=ss["Title"], textColor=ink, fontSize=20, spaceAfter=2)
    sub = ParagraphStyle("sub", parent=ss["Normal"], textColor=colors.HexColor("#8A7666"))
    body = ParagraphStyle("b", parent=ss["Normal"], textColor=ink, fontSize=10.5, leading=15)
    label = ParagraphStyle("l", parent=body, textColor=colors.HexColor("#5A4A3F"))
    test = ParagraphStyle("t", parent=body, textColor=verm, fontSize=9)

    rows = [
        (
            "Organiser",
            t["organiser"] + (f" (contact: {t['contact_name']})" if t.get("contact_name") else ""),
        ),
        (
            "Artists",
            f"{t['troupe']}" + (f", led by {t['artist_name']}" if t.get("artist_name") else ""),
        ),
        ("Performance", f"{t['art_form']} — {t['event_type']}"),
        ("Date and time", _when(t)),
        ("Duration", f"{t['duration_min']} minutes"),
        ("Venue", t["venue"]),
        ("Audience", str(t["audience_size"] or "—")),
        ("Performers", str(t["performers"] or "—")),
        ("Fee", rupees(t["fee"])),
        ("Advance", f"{rupees(t['advance'])} ({t['advance_percent']}%), after both parties sign"),
        ("Balance", f"{rupees(t['balance'])}. {t['balance_terms']}"),
        ("Cancellation", t["cancellation"]),
    ]
    if t.get("notes"):
        rows.append(("Notes", t["notes"]))
    table = Table(
        [[Paragraph(k, label), Paragraph(str(v), body)] for k, v in rows],
        colWidths=[38 * mm, None],
    )
    table.setStyle(
        TableStyle(
            [
                ("VALIGN", (0, 0), (-1, -1), "TOP"),
                ("LINEBELOW", (0, 0), (-1, -1), 0.4, colors.HexColor("#ECE3D6")),
                ("TOPPADDING", (0, 0), (-1, -1), 6),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 6),
            ]
        )
    )

    def stamp(ts: datetime | None, who: str, extra: str = "") -> str:
        if not ts:
            return f"{who}: <i>not yet signed</i>"
        return f"{who}: signed on {ts:%d %b %Y, %H:%M} UTC{extra}"

    story = [
        Paragraph("Booking agreement", h),
        Paragraph(f"Sutradhar · Agreement no. {str(c['id'])[:8].upper()}", sub),
        Spacer(1, 8 * mm),
        table,
        Spacer(1, 8 * mm),
        Paragraph(
            stamp(
                c.get("artist_confirmed_at"),
                "Artists",
                " with a one-time code" if c.get("otp_verified") else "",
            ),
            body,
        ),
        Paragraph(stamp(c.get("organiser_confirmed_at"), "Organiser"), body),
        Spacer(1, 6 * mm),
        Paragraph("TEST MODE — hackathon prototype. Payments are simulated; no money moves.", test),
    ]
    doc.build(story)
    return buf.getvalue()
