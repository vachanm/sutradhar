"""Small formatting helpers for spoken/English summaries (IST)."""

from datetime import datetime, timedelta, timezone

IST = timezone(timedelta(hours=5, minutes=30))


def when(dt: datetime) -> str:
    d = dt.astimezone(IST)
    h = d.hour % 12 or 12
    ampm = "am" if d.hour < 12 else "pm"
    return f"{d:%a} {d.day} {d:%b}, {h}:{d.minute:02d} {ampm}"


def rupees(n: int | float) -> str:
    n = int(round(n))
    s = str(abs(n))
    if len(s) > 3:
        head, tail = s[:-3], s[-3:]
        parts = []
        while len(head) > 2:
            parts.insert(0, head[-2:])
            head = head[:-2]
        if head:
            parts.insert(0, head)
        s = ",".join(parts) + "," + tail
    return f"₹{'-' if n < 0 else ''}{s}"
