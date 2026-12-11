"""Must match app/src/lib/languages.ts."""

LANGUAGE_CODES = ("en", "hi", "bn", "mr", "ta", "te", "kn", "ml", "gu", "pa", "or")

# App language code → Sarvam language code (Odia differs).
SARVAM_CODES = {c: f"{'od' if c == 'or' else c}-IN" for c in LANGUAGE_CODES}
