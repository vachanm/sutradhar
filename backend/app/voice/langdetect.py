"""Which language did the artist actually speak? The reply follows it (CLAUDE.md §5.3).

Code-mixed speech ("Saturday ಸಂಜೆ 6 ಗಂಟೆಗೆ show") is the norm, so the Indian script in the
transcript wins over Sarvam's single detected-language label.
"""

from app.services.languages import LANGUAGE_CODES

# Unicode blocks → app language. Devanagari is shared by Hindi and Marathi.
_BLOCKS = (
    (0x0900, 0x097F, "deva"),
    (0x0980, 0x09FF, "bn"),
    (0x0A00, 0x0A7F, "pa"),
    (0x0A80, 0x0AFF, "gu"),
    (0x0B00, 0x0B7F, "or"),
    (0x0B80, 0x0BFF, "ta"),
    (0x0C00, 0x0C7F, "te"),
    (0x0C80, 0x0CFF, "kn"),
    (0x0D00, 0x0D7F, "ml"),
)


def script_language(text: str, hint: str | None = None) -> str | None:
    """The Indian language whose script dominates `text`, or None if it has none."""
    counts: dict[str, int] = {}
    for ch in text or "":
        cp = ord(ch)
        for lo, hi, lang in _BLOCKS:
            if lo <= cp <= hi:
                counts[lang] = counts.get(lang, 0) + 1
                break
    if not counts:
        return None
    lang = max(counts, key=lambda k: counts[k])
    if lang == "deva":
        return hint if hint in ("hi", "mr") else "hi"
    return lang


def reply_language(
    text: str,
    *,
    detected: str | None,
    current: str | None,
    fallback: str,
    spoken: bool,
) -> str:
    """Pick the reply language for one turn.

    - Indian script in what they said → that language (even if mixed with English).
    - Otherwise a substantive voice turn uses Sarvam's detected language (may be English).
    - Short Latin-only answers ("yes", "ok", "haan") keep the conversation's language.
    - Typed Latin text keeps the conversation / app language (could be romanised Kannada).
    """
    hint = detected if detected in ("hi", "mr") else (current or fallback)
    by_script = script_language(text, hint)
    if by_script:
        return by_script
    base = current or fallback
    if spoken and len(text.split()) >= 3 and detected in LANGUAGE_CODES:
        return detected  # type: ignore[return-value]
    return base if base in LANGUAGE_CODES else "en"
