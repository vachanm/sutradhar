"""Dev CLI.

uv run python -m app.db seed        restore the demo seed data
uv run python -m app.db latest-qr   open the newest ticket's QR on this laptop
                                    (so one phone can scan another account's ticket)
"""

import subprocess
import sys
import tempfile

import psycopg

from app.core.config import get_settings


def seed() -> None:
    s = get_settings()
    with psycopg.connect(s.database_url) as conn, conn.transaction():
        conn.execute(s.seed_path.read_text(encoding="utf-8"))
    print("✓ demo seed restored")


def latest_qr() -> None:
    import qrcode  # dev dependency

    with psycopg.connect(get_settings().database_url) as conn:
        row = conn.execute(
            """select t.qr_token, t.serial_no, s.title, p.name
               from public.tickets t
               join public.bookings b on b.id = t.booking_id
               join public.shows s on s.id = b.show_id
               join public.profiles p on p.id = b.customer_id
               where not p.is_demo or p.phone = '+919000000101'
               order by t.created_at desc limit 1"""
        ).fetchone()
    if not row:
        print("No customer tickets yet — book one in the app first.")
        return
    token, serial, title, name = row
    path = f"{tempfile.gettempdir()}/sutradhar-ticket.png"
    qrcode.make(token).save(path)
    print(f"✓ {serial} · {title} · {name or 'guest'} → {path}")
    if sys.platform == "darwin":
        subprocess.run(["open", path], check=False)


def main() -> None:
    cmd = sys.argv[1] if len(sys.argv) > 1 else ""
    {"seed": seed, "latest-qr": latest_qr}.get(cmd, lambda: print(__doc__))()


if __name__ == "__main__":
    main()
