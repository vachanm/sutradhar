import pytest

from app.voice.langdetect import reply_language, script_language


@pytest.mark.parametrize(
    ("text", "expected"),
    [
        ("Saturday ಸಂಜೆ 6 ಗಂಟೆಗೆ show ಬೇಕು, 50 seats", "kn"),
        ("Saturday ആറു മണിക്ക് show വേണം, 50 seats", "ml"),
        ("शनिवार को शो चाहिए", "hi"),
        ("சனிக்கிழமை show வேணும்", "ta"),
        ("శనివారం show కావాలి", "te"),
        ("ଶନିବାର ଶୋ", "or"),
        ("How many seats are sold?", None),
        ("", None),
    ],
)
def test_script_language(text: str, expected: str | None) -> None:
    assert script_language(text) == expected


def test_devanagari_uses_marathi_hint() -> None:
    assert script_language("शनिवारी शो हवा आहे", hint="mr") == "mr"


def test_kannada_mixed_with_english_replies_in_kannada_even_in_english_app() -> None:
    lang = reply_language(
        "ಎಷ್ಟು seats sold ಆಗಿದೆ?", detected="en", current=None, fallback="en", spoken=True
    )
    assert lang == "kn"


def test_spoken_english_sentence_replies_in_english() -> None:
    assert (
        reply_language(
            "how many seats are sold", detected="en", current="kn", fallback="kn", spoken=True
        )
        == "en"
    )


def test_short_latin_answer_keeps_conversation_language() -> None:
    assert reply_language("ok yes", detected="en", current="kn", fallback="en", spoken=True) == "kn"


def test_typed_latin_keeps_app_language() -> None:
    assert (
        reply_language(
            "ninna show yavaga", detected=None, current=None, fallback="kn", spoken=False
        )
        == "kn"
    )


def test_spoken_language_without_script_uses_detection() -> None:
    assert (
        reply_language(
            "show on saturday evening", detected="ta", current=None, fallback="en", spoken=True
        )
        == "ta"
    )
